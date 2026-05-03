import fsExtra from "fs-extra";
const { ensureDirSync, existsSync, readdirSync, readJsonSync, writeJsonSync, readFileSync } = fsExtra;
import { dirname, join, resolve } from "path";
import { traceImpact } from "../../tools/trace-impact/index.js";

function loadJson(path, fallback) {
  return existsSync(path) ? readJsonSync(path) : fallback;
}

function loadGraph(graphDir) {
  const dir = resolve(graphDir);
  return {
    nodes: loadJson(join(dir, "nodes.json"), []),
    edges: loadJson(join(dir, "edges.json"), []),
    indexes: loadJson(join(dir, "indexes.json"), null),
    lifecycle: loadJson(join(dir, "manifest.json"), {}),
  };
}

function loadPatternIds(patternsDir) {
  const dir = resolve(patternsDir);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter(file => /\.json$/i.test(file))
    .map(file => {
      try {
        return readJsonSync(join(dir, file)).patternId;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function fileForNode(node) {
  return node?.file || node?.location?.file || null;
}

function evidenceForNode(node, reason) {
  return {
    type: "graph-node",
    ref: node.id,
    file: fileForNode(node),
    reason,
    confidence: node.semantic?.confidence >= 0.8 ? "high" : "medium",
  };
}

function planFiles(graph, trace) {
  const nodeIds = new Set([
    trace.target || trace.symbol,
    ...(trace.directImpact || []).map(item => item.nodeId),
    ...(trace.indirectImpact || []).map(item => item.nodeId),
  ].filter(Boolean));

  return [...nodeIds]
    .map(nodeId => graph.indexes?.nodesById?.[nodeId] || graph.nodes.find(node => node.id === nodeId))
    .map(fileForNode)
    .filter(Boolean)
    .filter((file, index, all) => all.indexOf(file) === index)
    .sort();
}

/**
 * Categorize files by architectural layer for implementation slices
 * @param {string[]} files - List of affected file paths
 * @param {Object} facts - Architecture facts
 * @returns {Object} Slices by layer
 */
function categorizeFilesByLayer(files, facts) {
  const slices = {
    api: { slice: "API boundary", files: [], changes: [], risks: [], tests: [] },
    domain: { slice: "Domain behavior", files: [], changes: [], risks: [], tests: [] },
    messaging: { slice: "Messaging", files: [], changes: [], risks: [], tests: [] },
    persistence: { slice: "Persistence", files: [], changes: [], risks: [], tests: [] },
    configuration: { slice: "Configuration", files: [], changes: [], risks: [], tests: [] },
  };

  const factsByFile = facts.facts?.reduce((acc, fact) => {
    if (fact.file) {
      acc[fact.file] ??= [];
      acc[fact.file].push(fact);
    }
    return acc;
  }, {});

  for (const file of files) {
    const fileFacts = factsByFile?.[file] || [];
    const ext = file.split('.').pop()?.toLowerCase();
    const pathLower = file.toLowerCase();

    // Categorize by fact types
    const hasApi = fileFacts.some(f => f.type === "api.endpoint");
    const hasEvent = fileFacts.some(f => f.type?.startsWith("event."));
    const hasData = fileFacts.some(f => f.type === "data.entity");
    const hasConfig = fileFacts.some(f => f.type === "config.key" || f.type === "feature.flag");

    // Determine layer by path patterns and facts
    if (hasApi || pathLower.includes('controller') || pathLower.includes('endpoint') || pathLower.includes('api') || ext === 'cs' && pathLower.includes('controller')) {
      slices.api.files.push(file);
      slices.api.changes.push("API surface update");
      slices.api.tests.push("API integration tests");
    } else if (hasEvent || pathLower.includes('event') || pathLower.includes('handler') || pathLower.includes('subscriber')) {
      slices.messaging.files.push(file);
      slices.messaging.changes.push("Event handling update");
      slices.messaging.tests.push("Event handler unit tests");
    } else if (hasData || pathLower.includes('repository') || pathLower.includes('dbcontext') || pathLower.includes('entity') || pathLower.includes('data')) {
      slices.persistence.files.push(file);
      slices.persistence.changes.push("Data access update");
      slices.persistence.tests.push("Repository tests");
    } else if (hasConfig || pathLower.includes('config') || pathLower.includes('settings') || pathLower.includes('feature')) {
      slices.configuration.files.push(file);
      slices.configuration.changes.push("Configuration update");
      slices.configuration.tests.push("Config validation tests");
    } else if (ext === 'cs' || ext === 'js' || ext === 'ts') {
      slices.domain.files.push(file);
      slices.domain.changes.push("Domain logic update");
      slices.domain.tests.push("Domain service unit tests");
    }
  }

  // Add risks based on layer
  for (const [layer, data] of Object.entries(slices)) {
    if (data.files.length > 5) {
      data.risks.push(`High file count in ${layer} layer may require phased implementation`);
    }
    if (data.files.length > 0 && data.changes.length === 0) {
      data.changes.push("Review and update");
    }
    if (data.files.length > 0 && data.tests.length === 0) {
      data.tests.push("Unit tests");
    }
  }

  return Object.entries(slices)
    .filter(([, data]) => data.files.length > 0)
    .map(([key, data]) => ({ layer: key, ...data }));
}

/**
 * Analyze contract risks from compliance report
 * @param {Object} report - Compliance report
 * @returns {Array} Contract risks
 */
function analyzeContractRisks(report) {
  const risks = [];

  if (!report) return risks;

  const detectorResults = report.detector_results || report.results || [];
  const failed = detectorResults.filter(r => r.status === "fail");
  for (const result of failed) {
    risks.push({
      contract: result.detector,
      severity: "high",
      description: result.reason,
      recommendedAction: result.recommendedAction,
    });
  }

  const manualItems = report.manual_review_required || [];
  if (manualItems.length > 0) {
    risks.push({
      contract: "manual-review",
      severity: "medium",
      description: `${manualItems.length} items require manual architecture review`,
      recommendedAction: "Schedule architecture review session",
    });
  }

  const unknown = detectorResults.filter(r => r.status === "unknown");
  if (unknown.length > 0) {
    risks.push({
      contract: "coverage-gap",
      severity: "low",
      description: `${unknown.length} contracts have unknown status - may need additional detectors`,
      recommendedAction: "Add detector coverage or document exceptions",
    });
  }

  return risks;
}

/**
 * Analyze test gaps - map affected files to potential test files
 * @param {string[]} affectedFiles - Files affected by the feature
 * @param {string} testDir - Test directory path
 * @returns {Array} Test gap analysis
 */
function analyzeTestGaps(affectedFiles, testDir = "test") {
  const gaps = [];

  for (const file of affectedFiles) {
    const fileName = file.split(/[/\\]/).pop();
    const baseName = fileName.replace(/\.(cs|js|ts|tsx|jsx)$/i, "");

    // Common test file patterns
    const testPatterns = [
      file.replace(/src\//, "test/").replace(/\.(cs|js|ts)$/, ".test.$1"),
      file.replace(/src\//, "test/").replace(/\.([^.]+)$/, ".$1.tests.$1"),
      `test/${baseName}.test.ts`,
      `test/${baseName}.test.js`,
      `test/${baseName}Tests.cs`,
      `test/${baseName}Test.cs`,
    ];

    const hasTest = testPatterns.some(pattern =>
      existsSync(resolve(pattern))
    );

    if (!hasTest) {
      gaps.push({
        sourceFile: file,
        suggestedTestPattern: testPatterns[0],
        coverageGap: "No corresponding test file found",
        priority: file.includes('Service') || file.includes('Controller') ? "high" : "medium",
      });
    }
  }

  return gaps;
}

/**
 * Map affected files to reference patterns
 * @param {string[]} affectedFiles - Affected files
 * @param {string} patternsDir - Patterns directory
 * @returns {Array} Pattern mappings
 */
function mapReferencePatterns(affectedFiles, patternsDir) {
  const mappings = [];
  const patternFiles = existsSync(patternsDir)
    ? readdirSync(patternsDir).filter(f => f.endsWith(".json"))
    : [];

  for (const file of affectedFiles) {
    const fileName = file.split(/[/\\]/).pop();

    for (const patternFile of patternFiles) {
      try {
        const pattern = readJsonSync(join(resolve(patternsDir), patternFile));
        const patternFiles = pattern.sourceFiles || [];

        if (patternFiles.some(pf => pf.includes(fileName) || file.includes(pf))) {
          mappings.push({
            affectedFile: file,
            patternId: pattern.patternId,
            patternName: pattern.name,
            relevance: "direct",
          });
        }
      } catch {
        // Skip invalid pattern files
      }
    }
  }

  // Deduplicate by affectedFile
  const unique = [];
  const seen = new Set();
  for (const m of mappings) {
    const key = `${m.affectedFile}-${m.patternId}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(m);
    }
  }

  return unique;
}

/**
 * Generate docs/ADR/NFR update proposals
 * @param {Array} contractsTouched - Contracts affected
 * @param {Object} report - Compliance report
 * @returns {Array} Update proposals
 */
function generateDocProposals(contractsTouched, report) {
  const proposals = [];

  for (const contract of contractsTouched) {
    proposals.push({
      document: contract,
      changeType: "review",
      reason: "Feature may affect contract obligations",
      suggestedAction: "Review and update if behavior changed",
    });
  }

  // Check for new patterns that might need ADRs
  const detectorResults = report?.detector_results || report?.results || [];
  const newPatterns = detectorResults.filter(r => r.status === "pass" && r.confidence < 0.8);
  if (newPatterns.length > 0) {
    proposals.push({
      document: "docs/decisions/ADR-new-patterns.md",
      changeType: "create",
      reason: "New architectural patterns detected without full confidence",
      suggestedAction: "Document new patterns as ADRs",
    });
  }

  return proposals;
}

/**
 * Generate rollback strategy
 * @param {Array} slices - Implementation slices
 * @returns {Object} Rollback strategy
 */
function generateRollbackStrategy(slices) {
  const steps = [];

  for (const slice of slices) {
    for (const file of slice.files) {
      steps.push({
        layer: slice.slice,
        file,
        rollbackAction: "Revert to previous version",
        verification: `Verify ${file.split(/[/\\]/).pop()} still compiles`,
      });
    }
  }

  return {
    strategy: "file-level revert",
    steps,
    criticalCheckpoints: [
      "All tests pass after revert",
      "API contracts still honored",
      "No data migration rollback needed",
    ],
    estimatedRollbackTime: `${Math.ceil(steps.length / 5)} hours`,
  };
}

/**
 * Identify manual review gates
 * @param {Array} slices - Implementation slices
 * @param {Array} contractRisks - Contract risks
 * @returns {Array} Review gates
 */
function identifyManualReviewGates(slices, contractRisks) {
  const gates = [];

  // Gate 1: High-risk slices
  const highRiskSlices = slices.filter(s => s.risks?.some(r => r.includes("High")));
  if (highRiskSlices.length > 0) {
    gates.push({
      gate: "architecture-review",
      trigger: "High-risk implementation slices detected",
      requiredApprover: "Architecture lead",
      criteria: "All high-risk slices reviewed and approved",
    });
  }

  // Gate 2: Contract violations
  const contractFailures = contractRisks.filter(r => r.severity === "high");
  if (contractFailures.length > 0) {
    gates.push({
      gate: "contract-compliance",
      trigger: "Failed architecture contracts",
      requiredApprover: "Security/Compliance officer",
      criteria: "All contract failures addressed or documented as exceptions",
    });
  }

  // Gate 3: New event publishing
  const messagingSlice = slices.find(s => s.slice === "Messaging");
  if (messagingSlice && messagingSlice.files.length > 0) {
    gates.push({
      gate: "event-contract-review",
      trigger: "New event publishing or subscription",
      requiredApprover: "Integration architect",
      criteria: "Event contracts documented and versioned",
    });
  }

  // Gate 4: Data layer changes
  const persistenceSlice = slices.find(s => s.slice === "Persistence");
  if (persistenceSlice && persistenceSlice.files.length > 0) {
    gates.push({
      gate: "data-migration-review",
      trigger: "Persistence layer changes",
      requiredApprover: "Data engineer",
      criteria: "Migration strategy reviewed, backup verified",
    });
  }

  // Default gate if no specific triggers
  if (gates.length === 0) {
    gates.push({
      gate: "standard-review",
      trigger: "Standard feature implementation",
      requiredApprover: "Tech lead",
      criteria: "Code review completed, tests passing",
    });
  }

  return gates;
}

function detectorReviewGates(report) {
  const detectorResults = report?.detector_results || report?.results || [];
  const gates = [];
  const failed = detectorResults.filter(result => result.status === "fail");
  const unknown = detectorResults.filter(result => result.status === "unknown");

  if (failed.length > 0) {
    gates.push({
      gate: "detector-failure-review",
      trigger: `${failed.length} compliance detector(s) failed`,
      requiredApprover: "Architecture or compliance reviewer",
      criteria: "Failures fixed or accepted as documented exceptions",
    });
  }

  if (unknown.length > 0) {
    gates.push({
      gate: "evidence-quality-review",
      trigger: `${unknown.length} compliance detector(s) returned unknown`,
      requiredApprover: "Tech lead",
      criteria: "Unknown detector outcomes reviewed against source evidence",
    });
  }

  return gates;
}

export function createFeaturePlan({
  task,
  target,
  graphDir = ".cortex/graph",
  patternsDir = ".cortex/patterns",
  complianceReport = ".cortex/reports/architecture-compliance.json",
  out = ".cortex/feature-plan.json",
  includeSlices = true,
} = {}) {
  if (!task) throw new Error("feature plan task is required");
  if (!target) throw new Error("--target is required");

  const graph = loadGraph(graphDir);
  const architectureFacts = loadJson(join(resolve(graphDir), "facts.json"), { facts: [] });
  const trace = traceImpact(graph, target, { direction: "both", maxDepth: 4 });
  const targetNode = graph.indexes?.nodesById?.[target] || graph.nodes.find(node => node.id === target);
  const affectedFiles = planFiles(graph, trace);
  const report = loadJson(resolve(complianceReport), null);
  const factsForFiles = architectureFacts.facts.filter(fact => affectedFiles.includes(fact.file));
  const contractsTouched = report?.contracts?.map(contract => contract.contractId) || [];
  const eventsIntroduced = factsForFiles
    .filter(fact => fact.type === "event.publish" || fact.type === "event.subscribe")
    .map(fact => fact.object);

  // Generate implementation slices if enabled
  const slices = includeSlices ? categorizeFilesByLayer(affectedFiles, architectureFacts) : [];

  // Analyze contract risks
  const contractRisks = analyzeContractRisks(report);

  // Analyze test gaps
  const testGaps = analyzeTestGaps(affectedFiles);

  // Map reference patterns
  const referencePatternMappings = mapReferencePatterns(affectedFiles, patternsDir);

  // Generate doc proposals
  const docProposals = generateDocProposals(contractsTouched, report);

  // Generate rollback strategy
  const rollbackStrategy = generateRollbackStrategy(slices);

  // Identify manual review gates
  const manualReviewGates = [
    ...identifyManualReviewGates(slices, contractRisks),
    ...detectorReviewGates(report),
  ];

  const plan = {
    feature: task,
    target,
    generatedAtUtc: new Date().toISOString(),
    version: "feature-plan-v2",
    affectedGraph: {
      traceTarget: target,
      directImpactCount: trace.directImpact?.length || 0,
      indirectImpactCount: trace.indirectImpact?.length || 0,
      risk: trace.risk || null,
    },
    // New: Implementation slices
    ...(includeSlices && { implementationSlices: slices }),
    referencePatterns: loadPatternIds(patternsDir),
    filesToModify: affectedFiles,
    contractsTouched,
    eventsIntroduced: [...new Set(eventsIntroduced)],
    // New: Contract risks
    ...(contractRisks.length > 0 && { contractRisks }),
    // New: Test gaps
    ...(testGaps.length > 0 && { testGaps }),
    // New: Reference pattern mappings
    ...(referencePatternMappings.length > 0 && { referencePatternMappings }),
    nfrRisks: report?.manual_review_required?.length
      ? ["Architecture compliance report contains manual review items."]
      : [],
    verificationPlan: [
      "Run npm test.",
      "Run cortex trace-impact for the target after implementation.",
      "Run cortex compliance check when ADR/NFR contracts exist.",
    ],
    // New: Doc proposals
    ...(docProposals.length > 0 && { docProposals }),
    docsToUpdate: contractsTouched.length ? ["docs/decisions or docs/nfr when behavior changes"] : [],
    // New: Rollback strategy
    ...(rollbackStrategy.steps.length > 0 && { rollbackStrategy }),
    // New: Manual review gates
    ...(manualReviewGates.length > 0 && { manualReviewGates }),
    openQuestions: trace.errors?.length
      ? trace.errors.map(error => `Trace impact issue: ${error}`)
      : [],
    evidence: [
      ...(targetNode ? [evidenceForNode(targetNode, "Feature target graph node.")] : []),
      ...factsForFiles.slice(0, 12).map(fact => ({
        type: "architecture-fact",
        ref: fact.id,
        file: fact.file,
        line: fact.line ?? null,
        reason: fact.reason,
        confidence: fact.confidence >= 0.8 ? "high" : "medium",
      })),
    ],
  };

  const targetPath = resolve(out);
  ensureDirSync(dirname(targetPath));
  writeJsonSync(targetPath, plan, { spaces: 2 });
  return plan;
}

export default {
  createFeaturePlan,
};
