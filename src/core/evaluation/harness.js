import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { analyzeRepo } from "../../lib/analyze-repo.js";
import { checkArchitectureCompliance } from "../compliance/check.js";
import { loadContext } from "../context/loader.js";
import { buildContextPack } from "../context/pack.js";
import { planRequiresRepomix } from "../context/repomix-decision.js";
import { readGraphDir } from "../graph/read-graph-dir.js";
import { createFeaturePlan } from "../planning/feature-plan.js";
import { createServiceBlueprint } from "../patterns/index.js";
import {
  createProposalSkeleton,
  getProposalStatus,
  runProposalVerification,
  updateProposalApproval,
} from "../proposal.js";
import { deriveSkillSupportState, listSkills } from "../skill-matcher.js";
import { buildTaskEnvelope } from "../task-orchestrator.js";
import { traceImpact } from "../../tools/trace-impact/index.js";

const WORKFLOW_SUBSCORE_KEYS = [
  "planning_quality",
  "evidence_completeness",
  "verification_success",
  "review_evidence_usefulness",
];
const OUTCOME_STATUS = {
  PASS: "pass",
  FAIL: "fail",
  BLOCKED: "blocked",
  UNKNOWN: "unknown",
};
const REVIEW_CONTEXT_REQUIRED_KEYS = ["repoMapCompact", "repoSymbolsRanked", "repoSymbolEdges"];
const REVIEW_CONTEXT_SUPPORT_KEYS = ["graphFacts", "relations", "mergedAst"];
const SUPPORTED_SKILL_TIER = "supported-core";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2));
}

function writeText(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value);
}

function suiteFiles(suiteDir) {
  return readdirSync(suiteDir)
    .filter(file => file.endsWith(".json"))
    .map(file => join(suiteDir, file))
    .sort();
}

function compare(actual, expected = {}) {
  const checks = [];
  const add = (name, pass, actualValue, expectedValue) =>
    checks.push({ name, pass, actual: actualValue, expected: expectedValue });

  if (expected.status !== undefined) add("status", actual.status === expected.status, actual.status, expected.status);
  if (expected.minEvidence !== undefined) {
    add(
      "minEvidence",
      (actual.evidence?.length || actual.detector_results?.flatMap(r => r.evidence || []).length || 0) >= expected.minEvidence,
      actual.evidence?.length || 0,
      expected.minEvidence,
    );
  }
  if (expected.maxUnknownRate !== undefined && actual.summary?.total) {
    const unknown = actual.summary.unknown ?? actual.summary.detectorUnknown ?? 0;
    add("maxUnknownRate", unknown / actual.summary.total <= expected.maxUnknownRate, unknown / actual.summary.total, expected.maxUnknownRate);
  }
  if (expected.minFiles !== undefined) {
    add(
      "minFiles",
      (actual.filesToModify?.length || actual.included?.files?.length || 0) >= expected.minFiles,
      actual.filesToModify?.length || actual.included?.files?.length || 0,
      expected.minFiles,
    );
  }
  if (expected.risk !== undefined) add("risk", actual.risk === expected.risk || actual.affectedGraph?.risk === expected.risk, actual.risk || actual.affectedGraph?.risk, expected.risk);

  return checks.length === 0 ? [{ name: "task-ran", pass: true }] : checks;
}

function buildGenericMetrics(actual) {
  return {
    evidence_count: actual.evidence?.length || actual.detector_results?.flatMap(item => item.evidence || []).length || 0,
    unknown_count: actual.summary?.unknown ?? actual.summary?.detectorUnknown ?? 0,
    touched_files: actual.filesToModify?.length || actual.included?.files?.length || 0,
    selected_skill_id: null,
    selected_skill_support_tier: null,
    selected_skill_stale: null,
    selected_context_strategy: null,
    requested_tier: null,
    selected_tier: null,
    repomix_required: null,
    verification_status: null,
    outcome_status: null,
  };
}

function uniqueStrings(values) {
  return [...new Set(values.filter(Boolean).map(value => String(value).trim()).filter(Boolean))];
}

function buildWorkflowSubscore(pass, reasons = []) {
  return {
    pass,
    reasons: uniqueStrings(reasons),
  };
}

function hasObjectShape(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

function buildWorkflowSubscores({
  graph,
  trace,
  envelope,
  proposal,
  verificationResult,
  reviewEvidence,
  lifecycleFiles,
}) {
  const targetNode = graph.indexes?.nodesById?.[proposal.target] || null;
  const hasGraphEvidence = Array.isArray(proposal.evidence) && proposal.evidence.some(item => item.type === "graph_node");
  const hasTraceEvidence = Array.isArray(proposal.evidence) && proposal.evidence.some(item => item.type === "trace_impact");
  const lifecycleFilesPresent = lifecycleFiles.every(filePath => existsSync(filePath));

  const planningReasons = [];
  if (!targetNode) planningReasons.push("Target symbol was not found in the analyzed graph.");
  if ((trace.errors || []).length > 0) planningReasons.push(`Trace-impact reported errors: ${trace.errors.join("; ")}`);
  if (!Array.isArray(proposal.scope) || proposal.scope.length === 0) planningReasons.push("Proposal scope is empty.");
  if (!envelope?.tier) planningReasons.push("Planning envelope did not resolve a context tier.");

  const evidenceReasons = [];
  if (!hasGraphEvidence) evidenceReasons.push("Proposal evidence is missing graph-node evidence.");
  if (!hasTraceEvidence) evidenceReasons.push("Proposal evidence is missing trace-impact evidence.");
  if (!lifecycleFilesPresent) evidenceReasons.push("Proposal lifecycle artifacts were not fully written.");

  const verificationReasons = [];
  if (verificationResult?.status !== "pass") {
    verificationReasons.push(`Verification status was ${verificationResult?.status || "not_run"}.`);
  }

  const reviewEvidenceReasons = [];
  if (!Array.isArray(reviewEvidence?.fileScope)) reviewEvidenceReasons.push("review-evidence.json is missing fileScope.");
  if (!reviewEvidence?.selectedTier) reviewEvidenceReasons.push("review-evidence.json is missing selectedTier.");
  if (!hasObjectShape(reviewEvidence?.budget)) reviewEvidenceReasons.push("review-evidence.json is missing budget.");
  if (!hasObjectShape(reviewEvidence?.verification)) reviewEvidenceReasons.push("review-evidence.json is missing verification.");
  if (!reviewEvidence?.riskSummary) reviewEvidenceReasons.push("review-evidence.json is missing riskSummary.");

  return {
    planning_quality: buildWorkflowSubscore(planningReasons.length === 0, planningReasons),
    evidence_completeness: buildWorkflowSubscore(evidenceReasons.length === 0, evidenceReasons),
    verification_success: buildWorkflowSubscore(verificationReasons.length === 0, verificationReasons),
    review_evidence_usefulness: buildWorkflowSubscore(reviewEvidenceReasons.length === 0, reviewEvidenceReasons),
  };
}

function collectWorkflowBlockingGaps(subscores, metrics, proposalStatus) {
  const gaps = [];
  for (const [key, subscore] of Object.entries(subscores || {})) {
    if (!subscore?.pass) {
      gaps.push(...(subscore.reasons || []).map(reason => `${key}: ${reason}`));
    }
  }
  if (metrics?.repomix_required === true) {
    gaps.push("Workflow required RepoMix escalation instead of staying on the repo-map-first proof path.");
  }
  if (proposalStatus?.status && proposalStatus.status !== "verified" && proposalStatus.status !== "approved") {
    gaps.push(`Final proposal status was ${proposalStatus.status}.`);
  }
  return uniqueStrings(gaps);
}

function buildWorkflowChecks(subscores, metrics) {
  const checks = WORKFLOW_SUBSCORE_KEYS.map(name => ({
    name,
    pass: subscores?.[name]?.pass === true,
    actual: subscores?.[name]?.reasons?.length ? subscores[name].reasons.join(" | ") : "pass",
  }));

  checks.push({
    name: "repomix_required",
    pass: metrics?.repomix_required === false,
    actual: metrics?.repomix_required,
    expected: false,
  });
  return checks;
}

function buildTaskFailureResult(task, started, err) {
  return {
    id: task.id || task.name,
    type: task.type,
    pass: false,
    duration_ms: Date.now() - started,
    checks: [{
      name: "task-ran",
      pass: false,
      actual: err.message,
    }],
    metrics: {
      evidence_count: 0,
      unknown_count: 0,
      touched_files: 0,
      selected_skill_id: null,
      selected_skill_support_tier: null,
      selected_skill_stale: null,
      selected_context_strategy: null,
      requested_tier: null,
      selected_tier: null,
      repomix_required: null,
      verification_status: null,
      outcome_status: OUTCOME_STATUS.BLOCKED,
    },
    subscores: {},
    knownBlockingGaps: [err.message],
    error: err.message,
  };
}

function buildRoutingMetrics(envelope, overrides = {}) {
  return {
    selected_skill_id: envelope?.routingMetadata?.selectedSkillId || null,
    selected_skill_support_tier: envelope?.routingMetadata?.selectedSkillSupportTier || null,
    selected_skill_stale: envelope?.routingMetadata?.selectedSkillStale === true,
    selected_context_strategy: envelope?.routingMetadata?.selectedContextStrategy || envelope?.selectedContextPlan?.strategy || null,
    requested_tier: envelope?.requestedTier || null,
    selected_tier: envelope?.selectedTier || envelope?.selectedContextPlan?.appliedTier || envelope?.tier || null,
    repomix_required: planRequiresRepomix(envelope?.selectedContextPlan),
    verification_status: null,
    outcome_status: null,
    ...overrides,
  };
}

function determineOutcomeStatus({ pass, error, verificationStatus }) {
  if (error) return OUTCOME_STATUS.BLOCKED;
  if (pass === true) return OUTCOME_STATUS.PASS;
  if (verificationStatus === "blocked") return OUTCOME_STATUS.BLOCKED;
  if (pass === false) return OUTCOME_STATUS.FAIL;
  return OUTCOME_STATUS.UNKNOWN;
}

function buildSingleEvalStatusMap(taskId, pass) {
  return taskId ? { [taskId]: { pass } } : {};
}

function createTempRepoCopy(repo) {
  const tempRoot = mkdtempSync(join(tmpdir(), "cortex-eval-workflow-"));
  const tempRepo = join(tempRoot, "repo");
  cpSync(repo, tempRepo, { recursive: true });
  return tempRepo;
}

async function runImplementationPlanningWorkflowTask(task, suiteRoot) {
  const repo = resolve(suiteRoot, task.repo || ".");
  const capabilityPath = resolve(suiteRoot, task.capability);
  const tempRepo = createTempRepoCopy(repo);
  const cortexDir = join(tempRepo, ".cortex");

  await analyzeRepo(tempRepo, cortexDir, {
    stdio: "pipe",
    skipRepomix: true,
    log: () => {},
  });

  const graphDir = join(cortexDir, "graph");
  const graph = readGraphDir(graphDir);
  const trace = traceImpact(graph, task.target, task.options || {});
  const envelope = await buildTaskEnvelope({
    task: task.task || task.name,
    repoPath: tempRepo,
    mode: "plan",
    modelProfile: task.modelProfile || "local-32k",
  });

  const proposalsDir = join(cortexDir, "proposals");
  const proposal = createProposalSkeleton({
    task: task.task || task.name,
    target: task.target,
    graphDir,
    capabilityPath,
    outDir: proposalsDir,
  });

  updateProposalApproval({
    proposalsDir,
    proposalId: proposal.proposal_id,
    status: "scope_approved",
    decision: "approved",
    decidedBy: "human:eval-harness",
    notes: "Scope approved by evaluation harness.",
    memoryUpdateAllowed: false,
  });

  const verificationResult = runProposalVerification({
    proposalsDir,
    proposalId: proposal.proposal_id,
    repoPath: tempRepo,
    capabilityPath,
  });
  const proposalStatus = getProposalStatus({
    proposalsDir,
    proposalId: proposal.proposal_id,
  });

  const reviewEvidencePath = join(proposal.proposal_dir || join(proposalsDir, proposal.proposal_id), "review-evidence.json");
  const reviewEvidence = existsSync(reviewEvidencePath) ? readJson(reviewEvidencePath) : null;
  const lifecycleFiles = [
    join(proposal.proposal_dir, "request.json"),
    join(proposal.proposal_dir, "context-pack.json"),
    join(proposal.proposal_dir, "evidence.json"),
    join(proposal.proposal_dir, "verification.json"),
    join(proposal.proposal_dir, "approval.json"),
    join(proposal.proposal_dir, "memory-update.proposed.json"),
    reviewEvidencePath,
  ];
  const repomixRequired = planRequiresRepomix(envelope.selectedContextPlan);
  const subscores = buildWorkflowSubscores({
    graph,
    trace,
    envelope,
    proposal,
    verificationResult,
    reviewEvidence,
    lifecycleFiles,
  });

  return {
    subscores,
    checks: buildWorkflowChecks(subscores, {
      repomix_required: repomixRequired,
    }),
    metrics: {
      ...buildRoutingMetrics(envelope, {
        repomix_required: repomixRequired,
        verification_status: verificationResult?.status || null,
      }),
      evidence_count: Array.isArray(proposal.evidence) ? proposal.evidence.length : 0,
      unknown_count: trace.errors?.length || 0,
      touched_files: Array.isArray(reviewEvidence?.fileScope) ? reviewEvidence.fileScope.length : Array.isArray(proposal.scope) ? proposal.scope.length : 0,
      review_evidence_present: Boolean(reviewEvidence),
    },
    knownBlockingGaps: collectWorkflowBlockingGaps(subscores, {
      repomix_required: repomixRequired,
    }, proposalStatus),
    workflow: {
      analyzed_repo: tempRepo,
      proposal_dir: proposal.proposal_dir,
      review_evidence_path: reviewEvidencePath,
      repomix_skipped: true,
    },
  };
}

async function runReviewContextProofTask(task, suiteRoot) {
  const repo = resolve(suiteRoot, task.repo || ".");
  const tempRepo = createTempRepoCopy(repo);
  const cortexDir = join(tempRepo, ".cortex");

  await analyzeRepo(tempRepo, cortexDir, {
    stdio: "pipe",
    skipRepomix: true,
    log: () => {},
  });

  const routedTask = task.task || task.name;
  const modelProfile = task.modelProfile || "local-32k";
  const envelope = await buildTaskEnvelope({
    task: routedTask,
    repoPath: tempRepo,
    mode: "plan",
    modelProfile,
  });

  let context = null;
  let loadError = null;
  try {
    context = await loadContext(envelope.requestedTier || envelope.tier, tempRepo, {
      task: routedTask,
      modelProfile,
    });
  } catch (err) {
    loadError = err;
  }

  const selectedContextPlan = context?.selectedContextPlan || envelope.selectedContextPlan || null;
  const selectedArtifacts = Array.isArray(context?.artifacts)
    ? context.artifacts
    : Array.isArray(selectedContextPlan?.selectedArtifacts)
      ? selectedContextPlan.selectedArtifacts
      : [];
  const selectedKeys = new Set(selectedArtifacts.map(artifact => artifact.key).filter(Boolean));
  const repomixRequired = planRequiresRepomix(selectedContextPlan);
  const graphFirstSelected = REVIEW_CONTEXT_REQUIRED_KEYS.every(key => selectedKeys.has(key))
    && REVIEW_CONTEXT_SUPPORT_KEYS.some(key => selectedKeys.has(key));

  const checks = [
    {
      name: "review_tier_selected",
      pass: envelope.requestedTier === "tier-4-review",
      actual: envelope.requestedTier,
      expected: "tier-4-review",
    },
    {
      name: "load_context_success",
      pass: loadError == null,
      actual: loadError ? loadError.message : "pass",
    },
    {
      name: "graph_first_artifacts_selected",
      pass: graphFirstSelected,
      actual: [...selectedKeys].join(", "),
    },
    {
      name: "repomix_required",
      pass: repomixRequired === false,
      actual: repomixRequired,
      expected: false,
    },
  ];

  const knownBlockingGaps = uniqueStrings([
    envelope.requestedTier === "tier-4-review" ? null : `Review proof routed to ${envelope.requestedTier || "unknown"} instead of tier-4-review.`,
    loadError ? `Context load failed: ${loadError.message}` : null,
    graphFirstSelected ? null : "Review proof did not select the required graph-first artifact set.",
    repomixRequired ? "Review proof still required RepoMix instead of staying on the graph-first path." : null,
  ]);

  return {
    checks,
    metrics: {
      ...buildRoutingMetrics(envelope, {
        selected_context_strategy: selectedContextPlan?.strategy || null,
        selected_tier: selectedContextPlan?.appliedTier || envelope.selectedTier || envelope.tier || null,
        repomix_required: repomixRequired,
      }),
      evidence_count: 0,
      unknown_count: loadError ? 1 : 0,
      touched_files: 0,
      context_load_success: loadError == null,
      graph_first_artifacts_selected: graphFirstSelected,
    },
    knownBlockingGaps,
    workflow: {
      analyzed_repo: tempRepo,
      repomix_skipped: true,
      selected_artifact_keys: [...selectedKeys],
    },
  };
}

async function runSupportedSkillRoutingTask(task, suiteRoot, options = {}) {
  const repo = resolve(suiteRoot, task.repo || ".");
  const tempRepo = createTempRepoCopy(repo);
  const cortexDir = join(tempRepo, ".cortex");

  await analyzeRepo(tempRepo, cortexDir, {
    stdio: "pipe",
    skipRepomix: true,
    log: () => {},
  });

  const envelope = await buildTaskEnvelope({
    task: task.task || task.name,
    repoPath: tempRepo,
    mode: task.mode || "plan",
    modelProfile: task.modelProfile || "local-32k",
  });

  const expectedSkillId = task.expectedSkillId || null;
  const supportState = deriveSkillSupportState(envelope.suggestedSkill?.support, {
    now: options.now,
    evalSuiteStatusById: buildSingleEvalStatusMap(task.id || task.name, envelope.suggestedSkill?.id === expectedSkillId),
  });
  const repomixRequired = planRequiresRepomix(envelope.selectedContextPlan);
  const checks = [
    {
      name: "expected_skill_selected",
      pass: envelope.suggestedSkill?.id === expectedSkillId,
      actual: envelope.suggestedSkill?.id || null,
      expected: expectedSkillId,
    },
    {
      name: "supported_core_skill",
      pass: envelope.suggestedSkill?.support?.tier === (task.expectedSupportTier || SUPPORTED_SKILL_TIER),
      actual: envelope.suggestedSkill?.support?.tier || null,
      expected: task.expectedSupportTier || SUPPORTED_SKILL_TIER,
    },
    {
      name: "routing_metadata_present",
      pass: Boolean(envelope.routingMetadata?.selectedContextStrategy),
      actual: envelope.routingMetadata || null,
    },
    {
      name: "repomix_required",
      pass: repomixRequired === false,
      actual: repomixRequired,
      expected: false,
    },
  ];

  return {
    checks,
    metrics: {
      ...buildRoutingMetrics(envelope, {
        selected_skill_stale: supportState.isStale,
        repomix_required: repomixRequired,
      }),
      evidence_count: 0,
      unknown_count: 0,
      touched_files: 0,
      selected_skill_stale_reasons: supportState.staleReasons,
    },
    knownBlockingGaps: uniqueStrings([
      envelope.suggestedSkill?.id === expectedSkillId ? null : `Expected ${expectedSkillId} but routed to ${envelope.suggestedSkill?.id || "none"}.`,
      envelope.suggestedSkill?.support?.tier === (task.expectedSupportTier || SUPPORTED_SKILL_TIER) ? null : `Selected skill did not have ${(task.expectedSupportTier || SUPPORTED_SKILL_TIER)} support tier.`,
      supportState.isStale ? `Selected skill is stale: ${supportState.staleReasons.join("; ")}` : null,
      repomixRequired ? "Supported-skill routing required RepoMix escalation." : null,
    ]),
    workflow: {
      analyzed_repo: tempRepo,
      repomix_skipped: true,
      expected_skill_id: expectedSkillId,
      selected_skill_id: envelope.suggestedSkill?.id || null,
    },
  };
}

async function runTask(task, suiteRoot, options = {}) {
  const started = Date.now();
  const repo = resolve(suiteRoot, task.repo || ".");

  try {
    let actual;
    let checks;
    let metrics;
    let subscores = {};
    let knownBlockingGaps = [];
    let workflow = null;

    if (task.type === "trace-impact") {
      actual = traceImpact(readGraphDir(resolve(repo, task.graph || ".cortex/graph")), task.target, task.options || {});
      checks = compare(actual, task.expect || {});
      metrics = buildGenericMetrics(actual);
    } else if (task.type === "context") {
      actual = buildContextPack({
        task: task.task || task.name,
        graphDir: resolve(repo, task.graph || ".cortex/graph"),
        capabilityPath: task.capability ? resolve(repo, task.capability) : undefined,
        memoryDir: task.memory ? resolve(repo, task.memory) : undefined,
      });
      checks = compare(actual, task.expect || {});
      metrics = buildGenericMetrics(actual);
    } else if (task.type === "compliance") {
      actual = checkArchitectureCompliance({
        repo,
        adrDir: task.adr || "docs/decisions",
        nfrDir: task.nfr,
        graphDir: task.graph || ".cortex/graph",
        out: task.out || ".cortex/eval/compliance.json",
      });
      checks = compare(actual, task.expect || {});
      metrics = buildGenericMetrics(actual);
    } else if (task.type === "feature-plan") {
      actual = createFeaturePlan({
        task: task.task || task.name,
        target: task.target,
        graphDir: resolve(repo, task.graph || ".cortex/graph"),
        patternsDir: resolve(repo, task.patterns || ".cortex/patterns"),
        complianceReport: resolve(repo, task.compliance || ".cortex/reports/architecture-compliance.json"),
        out: resolve(repo, task.out || ".cortex/eval/feature-plan.json"),
      });
      checks = compare(actual, task.expect || {});
      metrics = buildGenericMetrics(actual);
    } else if (task.type === "service-blueprint") {
      actual = createServiceBlueprint({
        name: task.service,
        fromPattern: resolve(repo, task.pattern),
        generateTasks: task.generateTasks === true,
        out: resolve(repo, task.out || ".cortex/eval/service-blueprint.json"),
      });
      checks = compare(actual, task.expect || {});
      metrics = buildGenericMetrics(actual);
    } else if (task.type === "review-context-proof") {
      const reviewResult = await runReviewContextProofTask(task, suiteRoot);
      metrics = reviewResult.metrics;
      checks = reviewResult.checks;
      knownBlockingGaps = reviewResult.knownBlockingGaps;
      workflow = reviewResult.workflow;
    } else if (task.type === "supported-skill-routing") {
      const supportedSkillResult = await runSupportedSkillRoutingTask(task, suiteRoot, options);
      metrics = supportedSkillResult.metrics;
      checks = supportedSkillResult.checks;
      knownBlockingGaps = supportedSkillResult.knownBlockingGaps;
      workflow = supportedSkillResult.workflow;
    } else if (task.type === "implementation-planning-workflow") {
      const workflowResult = await runImplementationPlanningWorkflowTask(task, suiteRoot);
      metrics = workflowResult.metrics;
      subscores = workflowResult.subscores;
      checks = workflowResult.checks;
      knownBlockingGaps = workflowResult.knownBlockingGaps;
      workflow = workflowResult.workflow;
    } else {
      throw new Error(`unknown eval task type: ${task.type}`);
    }

    const pass = task.type === "implementation-planning-workflow"
      ? WORKFLOW_SUBSCORE_KEYS.every(name => subscores?.[name]?.pass === true) && metrics.repomix_required === false
      : checks.every(check => check.pass);
    metrics.outcome_status = determineOutcomeStatus({
      pass,
      verificationStatus: metrics?.verification_status,
    });

    return {
      id: task.id || task.name,
      type: task.type,
      pass,
      duration_ms: Date.now() - started,
      checks,
      metrics,
      subscores,
      knownBlockingGaps,
      workflow,
    };
  } catch (err) {
    return buildTaskFailureResult(task, started, err);
  }
}

function buildSupportedSkillSummaries(results, options = {}) {
  const evalSuiteStatusById = Object.fromEntries(
    results.map(result => [result.id, { pass: result.pass, outcome_status: result.metrics?.outcome_status || null }]),
  );
  const supportedSkills = listSkills({now: options.now})
    .filter(skill => skill.support?.tier === SUPPORTED_SKILL_TIER)
    .sort((left, right) => left.id.localeCompare(right.id));

  return supportedSkills.map(skill => {
    const supportState = deriveSkillSupportState(skill.support, { evalSuiteStatusById, now: options.now });
    const matchedResults = results.filter(result => skill.support?.evalSuiteIds?.includes(result.id));
    const latestResult = matchedResults[0] || null;
    return {
      id: skill.id,
      displayName: skill.displayName,
      supportTier: skill.support?.tier || null,
      workflowRole: skill.support?.workflowRole || null,
      lastReviewed: skill.support?.lastReviewed || null,
      evalSuiteIds: skill.support?.evalSuiteIds || [],
      pass: matchedResults.length > 0 && matchedResults.every(result => result.pass === true),
      stale: supportState.isStale,
      staleReasons: supportState.staleReasons,
      selected_context_strategy: latestResult?.metrics?.selected_context_strategy || null,
      outcome_status: latestResult?.metrics?.outcome_status || (supportState.isStale ? OUTCOME_STATUS.FAIL : OUTCOME_STATUS.UNKNOWN),
      missingFromRun: matchedResults.length === 0,
    };
  });
}

function buildEvaluationScorecard(results, outPath, options = {}) {
  const workflowResults = results.filter(result => result.type === "implementation-planning-workflow");
  const reviewContextResults = results.filter(result => result.type === "review-context-proof");
  const supportedSkillResults = results.filter(result => result.type === "supported-skill-routing");
  const proofResults = [...workflowResults, ...reviewContextResults];
  const supportedSkillSummaries = buildSupportedSkillSummaries(results, options);
  const subscoreSummary = Object.fromEntries(
    WORKFLOW_SUBSCORE_KEYS.map(name => {
      const passed = workflowResults.filter(result => result.subscores?.[name]?.pass === true).length;
      return [name, {
        passed,
        total: workflowResults.length,
        pass: workflowResults.length > 0 && passed === workflowResults.length,
      }];
    }),
  );
  const workflowSummaries = workflowResults.map(result => ({
    id: result.id,
    pass: result.pass,
    selected_context_strategy: result.metrics?.selected_context_strategy || null,
    requested_tier: result.metrics?.requested_tier || null,
    selected_tier: result.metrics?.selected_tier || null,
    repomix_required: result.metrics?.repomix_required === true,
    verification_status: result.metrics?.verification_status || null,
    known_blocking_gaps: result.knownBlockingGaps || [],
  }));
  const reviewContextSummaries = reviewContextResults.map(result => ({
    id: result.id,
    pass: result.pass,
    selected_context_strategy: result.metrics?.selected_context_strategy || null,
    requested_tier: result.metrics?.requested_tier || null,
    selected_tier: result.metrics?.selected_tier || null,
    repomix_required: result.metrics?.repomix_required === true,
    context_load_success: result.metrics?.context_load_success === true,
    graph_first_artifacts_selected: result.metrics?.graph_first_artifacts_selected === true,
    known_blocking_gaps: result.knownBlockingGaps || [],
  }));
  const scorecard = {
    primaryWorkflowPass: workflowResults.length > 0 && workflowResults.every(result => result.pass),
    workflowTaskCount: workflowResults.length,
    passedWorkflowTaskCount: workflowResults.filter(result => result.pass).length,
    reviewContextProofPass: reviewContextResults.length > 0 && reviewContextResults.every(result => result.pass),
    reviewContextTaskCount: reviewContextResults.length,
    passedReviewContextTaskCount: reviewContextResults.filter(result => result.pass).length,
    supportedSkillPass: supportedSkillSummaries.length > 0 && supportedSkillSummaries.every(item => item.pass === true && item.stale === false),
    supportedSkillTaskCount: supportedSkillResults.length,
    passedSupportedSkillTaskCount: supportedSkillResults.filter(result => result.pass).length,
    subscores: subscoreSummary,
    budgetSafeRouting: proofResults.length > 0 && proofResults.every(result => result.metrics?.repomix_required === false),
    repomixRequired: proofResults.some(result => result.metrics?.repomix_required === true),
    knownBlockingGaps: uniqueStrings([
      ...proofResults.flatMap(result => result.knownBlockingGaps || []),
      ...supportedSkillSummaries.flatMap(item => item.staleReasons || []),
    ]),
    workflowSummaries,
    reviewContextSummaries,
    supportedSkillSummaries,
    markdownPath: join(dirname(resolve(outPath)), "scorecard.md"),
  };
  return scorecard;
}

function renderEvaluationScorecardMarkdown(scorecard) {
  const lines = [
    "# Cortex Eval Scorecard",
    "",
    "## Primary Workflow",
    `- Pass: ${scorecard.primaryWorkflowPass ? "yes" : "no"}`,
    `- Workflow tasks: ${scorecard.passedWorkflowTaskCount}/${scorecard.workflowTaskCount}`,
    `- Review context proof: ${scorecard.reviewContextProofPass ? "yes" : "no"}`,
    `- Review proof tasks: ${scorecard.passedReviewContextTaskCount}/${scorecard.reviewContextTaskCount}`,
    `- Supported skills: ${scorecard.passedSupportedSkillTaskCount}/${scorecard.supportedSkillTaskCount}`,
    `- Supported-skill gate: ${scorecard.supportedSkillPass ? "yes" : "no"}`,
    `- Budget-safe routing: ${scorecard.budgetSafeRouting ? "yes" : "no"}`,
    `- RepoMix required: ${scorecard.repomixRequired ? "yes" : "no"}`,
    "",
    "## Subscores",
  ];

  for (const key of WORKFLOW_SUBSCORE_KEYS) {
    const summary = scorecard.subscores?.[key] || { passed: 0, total: 0, pass: false };
    lines.push(`- ${key}: ${summary.passed}/${summary.total} (${summary.pass ? "pass" : "fail"})`);
  }

  if (scorecard.workflowSummaries.length === 0) {
    lines.push("");
    lines.push("## Workflow Results");
    lines.push("- No implementation-planning-workflow tasks were executed.");
  } else {
    for (const workflow of scorecard.workflowSummaries) {
      lines.push("");
      lines.push(`## ${workflow.id}`);
      lines.push(`- Pass: ${workflow.pass ? "yes" : "no"}`);
      lines.push(`- Selected context strategy: ${workflow.selected_context_strategy || "unknown"}`);
      lines.push(`- Requested tier: ${workflow.requested_tier || "unknown"}`);
      lines.push(`- Selected tier: ${workflow.selected_tier || "unknown"}`);
      lines.push(`- RepoMix required: ${workflow.repomix_required ? "yes" : "no"}`);
      lines.push(`- Verification status: ${workflow.verification_status || "unknown"}`);
      if ((workflow.known_blocking_gaps || []).length === 0) {
        lines.push("- Known blocking gaps: none");
      } else {
        lines.push("- Known blocking gaps:");
        for (const gap of workflow.known_blocking_gaps) {
          lines.push(`  - ${gap}`);
        }
      }
    }
  }

  if (scorecard.reviewContextSummaries.length === 0) {
    lines.push("");
    lines.push("## Review Context Proofs");
    lines.push("- No review-context-proof tasks were executed.");
  } else {
    for (const review of scorecard.reviewContextSummaries) {
      lines.push("");
      lines.push(`## ${review.id}`);
      lines.push(`- Pass: ${review.pass ? "yes" : "no"}`);
      lines.push(`- Selected context strategy: ${review.selected_context_strategy || "unknown"}`);
      lines.push(`- Requested tier: ${review.requested_tier || "unknown"}`);
      lines.push(`- Selected tier: ${review.selected_tier || "unknown"}`);
      lines.push(`- RepoMix required: ${review.repomix_required ? "yes" : "no"}`);
      lines.push(`- Context load success: ${review.context_load_success ? "yes" : "no"}`);
      lines.push(`- Graph-first artifacts selected: ${review.graph_first_artifacts_selected ? "yes" : "no"}`);
      if ((review.known_blocking_gaps || []).length === 0) {
        lines.push("- Known blocking gaps: none");
      } else {
        lines.push("- Known blocking gaps:");
        for (const gap of review.known_blocking_gaps) {
          lines.push(`  - ${gap}`);
        }
      }
    }
  }

  if (scorecard.supportedSkillSummaries.length === 0) {
    lines.push("");
    lines.push("## Supported Skills");
    lines.push("- No supported-skill routing tasks were executed.");
  } else {
    for (const skill of scorecard.supportedSkillSummaries) {
      lines.push("");
      lines.push(`## ${skill.id}`);
      lines.push(`- Pass: ${skill.pass ? "yes" : "no"}`);
      lines.push(`- Support tier: ${skill.supportTier || "unknown"}`);
      lines.push(`- Workflow role: ${skill.workflowRole || "unknown"}`);
      lines.push(`- Last reviewed: ${skill.lastReviewed || "unknown"}`);
      lines.push(`- Stale: ${skill.stale ? "yes" : "no"}`);
      lines.push(`- Selected context strategy: ${skill.selected_context_strategy || "unknown"}`);
      lines.push(`- Outcome status: ${skill.outcome_status || "unknown"}`);
      lines.push(`- Missing from run: ${skill.missingFromRun ? "yes" : "no"}`);
      if ((skill.staleReasons || []).length === 0) {
        lines.push("- Stale reasons: none");
      } else {
        lines.push("- Stale reasons:");
        for (const reason of skill.staleReasons) {
          lines.push(`  - ${reason}`);
        }
      }
    }
  }

  lines.push("");
  lines.push("## Known Blocking Gaps");
  if ((scorecard.knownBlockingGaps || []).length === 0) {
    lines.push("- none");
  } else {
    for (const gap of scorecard.knownBlockingGaps) {
      lines.push(`- ${gap}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

export async function runEvaluationSuite({ suiteDir, out = ".cortex/eval/results.json" } = {}, options = {}) {
  if (!suiteDir) throw new Error("suite directory is required");
  const root = resolve(suiteDir);
  if (!existsSync(root)) throw new Error(`suite directory not found: ${suiteDir}`);

  const tasks = suiteFiles(root).flatMap(file => {
    const value = readJson(file);
    return Array.isArray(value.tasks) ? value.tasks : [value];
  });
  const results = [];
  for (const task of tasks) {
    results.push(await runTask(task, root, options));
  }

  const passed = results.filter(result => result.pass).length;
  const failed = results.length - passed;
  const report = {
    version: "cortex-eval-v1",
    generatedAtUtc: new Date().toISOString(),
    suite: root,
    summary: {
      total: results.length,
      passed,
      failed,
      pass_rate: results.length ? Math.round((passed / results.length) * 100) / 100 : 1,
      evidence_count: results.reduce((sum, result) => sum + (result.metrics?.evidence_count || 0), 0),
      unknown_count: results.reduce((sum, result) => sum + (result.metrics?.unknown_count || 0), 0),
      runtime_ms: results.reduce((sum, result) => sum + result.duration_ms, 0),
    },
    results,
  };
  report.scorecard = buildEvaluationScorecard(results, out, options);

  writeJson(out, report);
  writeText(report.scorecard.markdownPath, renderEvaluationScorecardMarkdown(report.scorecard));
  return report;
}

export {
  buildEvaluationScorecard,
  renderEvaluationScorecardMarkdown,
};

export default {
  buildEvaluationScorecard,
  renderEvaluationScorecardMarkdown,
  runEvaluationSuite,
};
