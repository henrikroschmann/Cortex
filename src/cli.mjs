#!/usr/bin/env node

import { Command } from "commander";
import { resolve } from "path";
import pkgJson from "../package.json" with { type: "json" };
const { version } = pkgJson;
import { analyzeRepo } from "./lib/analyze-repo.js";
import { ensureRepomix } from "./core/tool-installer.js";
import { selectTier, getTierArtifacts } from "./core/task-routing.js";
import { buildTaskEnvelope, getSkillWithContext, listSkills } from "./core/task-orchestrator.js";
import { loadGraph } from "./core/graph/load-graph.js";
import { buildContextPack } from "./core/context-pack.js";
import { createProposalSkeleton } from "./core/proposal.js";
import { acceptMemory, findScopedMemoryEntries, invalidateMemoryEntry, listMemory, refreshMemory, rejectMemory, reviewMemory } from "./core/approved-memory.js";
import { getCapabilitiesReport } from "./core/capabilities-report.js";
import { checkArchitectureCompliance } from "./core/compliance.js";
import { createFeaturePlan } from "./core/feature-plan.js";
import { createServiceBlueprint, extractPatternPackage } from "./core/patterns.js";
import { runDetectors, evaluateDetector, DETECTOR_REGISTRY, DETECTOR_CATEGORIES } from "./core/compliance-detectors-v2.js";
import { validatePatch } from "./core/patch-validation.js";
import { runEvaluationSuite } from "./core/eval-harness.js";
import { traceImpact } from "./tools/trace-impact/index.js";
import { getProposalStatus, readProposal, runProposalVerification, updateProposalApproval } from "./core/proposal.js";
import { startUiServer } from "./core/ui/server.js";
import fsExtra from "fs-extra";
const { existsSync, readJsonSync, writeFileSync } = fsExtra;

function generateMarkdown(result, repoPath) {
  const lines = [
    `# Context Tier Extraction`,
    ``,
    `**Repository:** ${repoPath}`,
    `**Task:** ${result.task}`,
    `**Selected Tier:** ${result.selectedTier}`,
    `**Estimated Tokens:** ${result.estimatedTokens.toLocaleString()}`,
    ``,
    `## Tier Definition`,
    ``,
    result.tierDefinition?.description || "No description available.",
    ``,
    `## Artifacts`,
    ``,
    `| Artifact | Estimated Tokens |`,
    `|----------|------------------|`,
  ];

  for (const artifact of result.artifacts) {
    lines.push(`| ${artifact.key} | ${artifact.estimatedTokens.toLocaleString()} |`);
  }

  lines.push("");
  lines.push("## Usage Guidance");
  lines.push("");

  const tier = result.selectedTier;
  if (tier === "tier-1-orient") {
    lines.push("Use this tier for **orientation** tasks: understanding what exists, finding files, exploring structure.");
  } else if (tier === "tier-2-navigate") {
    lines.push("Use this tier for **navigation** tasks: locating specific code, understanding relationships, tracing flows.");
  } else if (tier === "tier-3-implement") {
    lines.push("Use this tier for **implementation** tasks: adding features, fixing bugs, refactoring.");
  } else if (tier === "tier-4-review") {
    lines.push("Use this tier for **review** tasks: code review, auditing, validation.");
  } else if (tier === "tier-5-full") {
    lines.push("Use this tier for **full analysis** tasks: debugging, impact analysis, cross-cutting concerns.");
  }

  return lines.join("\n");
}

export function createProgram() {
  const program = new Command();

  program
    .name("cortex")
    .description("Portable repo intelligence generator")
    .version(version);

  program
    .command("capabilities")
    .description("Report implemented, preview, and target runtime capabilities")
    .action(() => {
      process.stdout.write(`${JSON.stringify(getCapabilitiesReport(), null, 2)}\n`);
    });

  program
    .command("ui [repoPath]")
    .description("Serve a local read-only dashboard for Cortex artifacts")
    .option("--graph <dir>", "graph directory; must stay inside <repo>/.cortex")
    .option("--host <host>", "host to bind", "127.0.0.1")
    .option("--port <port>", "port to bind", value => Number.parseInt(value, 10), 8787)
    .option("--no-open", "do not open the dashboard in a browser")
    .action(async (repoPath = ".", options) => {
      try {
        const result = await startUiServer({
          repoPath,
          graphDir: options.graph,
          host: options.host,
          port: options.port,
          open: options.open,
        });

        process.stdout.write(`Cortex UI: ${result.url}\n`);
        process.stdout.write(`Repository: ${result.repoPath}\n`);
        process.stdout.write(`Artifacts: ${result.cortexDir}\n`);
        process.stdout.write(`Graph: ${result.graphDir}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  program
    .command("analyze <repoPath>")
    .option("-o, --out <dir>", "output directory", ".cortex")
    .option("-t, --tier <task>", "task description to extract context tier")
    .option("-f, --format <format>", "output format: json, markdown, or both", "both")
    .option("--no-install", "skip auto-installing missing tools")
    .option("--skip-repomix", "skip RepoMix pack generation and write placeholder pack artifacts")
    .action(async (repoPath, options) => {
      const out = resolve(options.out);

      try {
        if (!options.noInstall && !options.skipRepomix) {
          await ensureRepomix({ log: msg => process.stderr.write(msg + "\n") });
        }

        await analyzeRepo(repoPath, out, {
          stdio: "inherit",
          skipRepomix: options.skipRepomix === true,
          log: message => {
            process.stdout.write(`${message}\n`);
          }
        });

        if (options.tier) {
          const manifestPath = resolve(out, "manifest.json");

          if (!existsSync(manifestPath)) {
            process.stderr.write(`ERROR: manifest.json not found at ${manifestPath}\n`);
            process.exit(1);
          }

          const manifest = readJsonSync(manifestPath);
          const tier = selectTier(options.tier);
          const { tierData, artifacts } = getTierArtifacts(manifest, tier);
          const totalTokens = artifacts.reduce((sum, a) => sum + a.estimatedTokens, 0);

          const result = {
            task: options.tier,
            selectedTier: tier,
            estimatedTokens: totalTokens,
            artifacts,
            tierDefinition: tierData,
          };

          const format = options.format || "both";

          if (format === "json" || format === "both") {
            process.stdout.write("\n--- TIER EXTRACTION (JSON) ---\n");
            process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
          }

          if (format === "markdown" || format === "both") {
            const markdown = generateMarkdown(result, repoPath);
            process.stdout.write("\n--- TIER EXTRACTION (MARKDOWN) ---\n");
            process.stdout.write(`${markdown}\n`);

            const mdPath = resolve(out, "tier-extraction.md");
            writeFileSync(mdPath, markdown);
            process.stdout.write(`\n[Markdown saved to: ${mdPath}]\n`);
          }

          process.stdout.write("\n--- TIER SUMMARY ---\n");
          process.stdout.write(`Task: ${options.tier}\n`);
          process.stdout.write(`Selected Tier: ${tier}\n`);
          process.stdout.write(`Estimated Tokens: ${totalTokens.toLocaleString()}\n`);
          process.stdout.write(`Artifacts: ${artifacts.length}\n`);
          for (const artifact of artifacts) {
            process.stdout.write(`  - ${artifact.key}: ${artifact.estimatedTokens.toLocaleString()} tokens\n`);
          }
        }

        process.stdout.write("done\n");
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  program
    .command("trace-impact <symbol>")
    .option("--graph <dir>", "graph directory", ".cortex/graph")
    .option("--max-depth <n>", "maximum traversal depth", value => Number.parseInt(value, 10), 4)
    .option("--min-confidence <n>", "minimum path confidence", value => Number.parseFloat(value), 0.1)
    .option("--direction <mode>", "traversal direction: forward, reverse, or both", "forward")
    .option("--strict", "refuse stale or dirty graph data", false)
    .action((symbol, options) => {
      try {
        const graph = loadGraph(options.graph);
        const result = traceImpact(graph, symbol, {
          maxDepth: options.maxDepth,
          minConfidence: options.minConfidence,
          direction: options.direction,
          strict: options.strict,
        });

        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        if (result.errors.length > 0) {
          process.exit(1);
        }
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  program
    .command("context <task>")
    .description("Build a capability-gated context pack")
    .option("--graph <dir>", "graph directory", ".cortex/graph")
    .option("--capability <file>", "capability token JSON file")
    .option("--out <file>", "context pack output file", ".cortex/context/ctx.json")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .option("--audit-log <file>", "authorization audit log path")
    .option("--memory <dir>", "approved memory directory")
    .action((task, options) => {
      try {
        const pack = buildContextPack({
          task,
          graphDir: options.graph,
          capabilityPath: options.capability,
          out: options.out,
          actor: options.actor,
          auditLog: options.auditLog,
          memoryDir: options.memory,
        });

        process.stdout.write(`${JSON.stringify(pack, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  program
    .command("propose <task>")
    .description("Create an evidence-first proposal skeleton")
    .requiredOption("--target <symbol>", "target graph symbol id")
    .option("--graph <dir>", "graph directory", ".cortex/graph")
    .option("--capability <file>", "capability token JSON file")
    .option("--out <file>", "proposal output file")
    .option("--out-dir <dir>", "proposal directory root")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .option("--max-depth <n>", "maximum trace-impact traversal depth", value => Number.parseInt(value, 10), 4)
    .option("--min-confidence <n>", "minimum path confidence", value => Number.parseFloat(value), 0.1)
    .option("--direction <mode>", "trace-impact traversal direction: forward, reverse, or both", "both")
    .action((task, options) => {
      try {
        const proposal = createProposalSkeleton({
          task,
          target: options.target,
          graphDir: options.graph,
          capabilityPath: options.capability,
          out: options.out,
          outDir: options.outDir,
          actor: options.actor,
          maxDepth: options.maxDepth,
          minConfidence: options.minConfidence,
          direction: options.direction,
        });

        process.stdout.write(`${JSON.stringify(proposal, null, 2)}\n`);
        if (proposal.type === "insufficient_evidence" || proposal.type === "policy_blocked") {
          process.exitCode = 1;
        }
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const proposal = program
    .command("proposal")
    .description("Manage proposal lifecycle");

  proposal
    .command("get <proposalId>")
    .description("Read proposal lifecycle artifacts from disk")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .action((proposalId, options) => {
      try {
        const result = readProposal({ proposalsDir: options.proposals, proposalId });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  proposal
    .command("status <proposalId>")
    .description("Show proposal approval and verification status")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .action((proposalId, options) => {
      try {
        const result = getProposalStatus({ proposalsDir: options.proposals, proposalId });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  proposal
    .command("approve-scope <proposalId>")
    .description("Record scope approval for a proposal")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--actor <actor>", "approver actor id", "human:cli")
    .option("--notes <text>", "review notes")
    .action((proposalId, options) => {
      try {
        const result = updateProposalApproval({
          proposalsDir: options.proposals,
          proposalId,
          status: "scope_approved",
          decision: "approved",
          decidedBy: options.actor,
          notes: options.notes || "Scope approved.",
          memoryUpdateAllowed: false,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  proposal
    .command("approve-plan <proposalId>")
    .description("Record plan approval and enable memory updates")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--actor <actor>", "approver actor id", "human:cli")
    .option("--notes <text>", "review notes")
    .action((proposalId, options) => {
      try {
        const result = updateProposalApproval({
          proposalsDir: options.proposals,
          proposalId,
          status: "approved",
          decision: "approved",
          decidedBy: options.actor,
          notes: options.notes || "Plan approved.",
          memoryUpdateAllowed: true,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  proposal
    .command("reject <proposalId>")
    .description("Reject a proposal")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--actor <actor>", "reviewer actor id", "human:cli")
    .option("--reason <text>", "rejection reason")
    .action((proposalId, options) => {
      try {
        const result = updateProposalApproval({
          proposalsDir: options.proposals,
          proposalId,
          status: "rejected",
          decision: "rejected",
          decidedBy: options.actor,
          reason: options.reason || "Human reviewer rejected proposal.",
          memoryUpdateAllowed: false,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  proposal
    .command("verify <proposalId>")
    .description("Run proposal verification commands")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--repo <path>", "repository root for verification", ".")
    .option("--capability <file>", "capability token JSON file")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .option("--timeout <ms>", "command timeout in milliseconds", value => Number.parseInt(value, 10), 120000)
    .action((proposalId, options) => {
      try {
        const result = runProposalVerification({
          proposalsDir: options.proposals,
          proposalId,
          repoPath: options.repo,
          capabilityPath: options.capability,
          actor: options.actor,
          timeoutMs: options.timeout,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const skills = program
    .command("skills")
    .description("Route LLM prompts to Cortex skills");

  skills
    .command("list")
    .description("List available Cortex skills")
    .action(() => {
      try {
        process.stdout.write(`${JSON.stringify({ skills: listSkills() }, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  skills
    .command("route <task>")
    .description("Select the best Cortex skill and context tier for a task")
    .option("--repo <path>", "repository path", ".")
    .option("--mode <mode>", "task mode: plan, fix, implement, or run", "run")
    .action(async (task, options) => {
      try {
        const result = await buildTaskEnvelope({
          task,
          repoPath: options.repo,
          mode: options.mode,
        });

        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  skills
    .command("get <skillId>")
    .description("Get a Cortex skill with selected context metadata for a task")
    .requiredOption("--task <task>", "task description")
    .option("--repo <path>", "repository path", ".")
    .option("--mode <mode>", "task mode: plan, fix, implement, or run", "run")
    .action(async (skillId, options) => {
      try {
        const result = await getSkillWithContext({
          skillName: skillId,
          task: options.task,
          repoPath: options.repo,
          mode: options.mode,
        });

        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const memory = program
    .command("memory")
    .description("Manage human-approved Cortex memory");

  memory
    .command("accept <proposalId>")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .option("--capability <file>", "capability token JSON file")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .action((proposalId, options) => {
      try {
        const result = acceptMemory({
          proposalId,
          proposalsDir: options.proposals,
          memoryDir: options.memory,
          capabilityPath: options.capability,
          actor: options.actor,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  memory
    .command("reject <proposalId>")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .option("--capability <file>", "capability token JSON file")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .action((proposalId, options) => {
      try {
        const result = rejectMemory({
          proposalId,
          proposalsDir: options.proposals,
          memoryDir: options.memory,
          capabilityPath: options.capability,
          actor: options.actor,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  memory
    .command("list")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .action((options) => {
      try {
        const result = listMemory({ memoryDir: options.memory });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  memory
    .command("invalidate <entryId>")
    .description("Invalidate an accepted memory entry")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .option("--reason <text>", "invalidation reason", "invalidated by reviewer")
    .option("--actor <actor>", "reviewer actor id", "human:cli")
    .option("--capability <file>", "capability token JSON file")
    .action((entryId, options) => {
      try {
        const result = invalidateMemoryEntry({
          entryId,
          memoryDir: options.memory,
          reason: options.reason,
          invalidatedBy: options.actor,
          capabilityPath: options.capability,
          actor: options.actor,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  memory
    .command("review")
    .description("Review accepted memory entries and surface due or invalidated entries")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .action((options) => {
      try {
        const result = reviewMemory({ memoryDir: options.memory });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  memory
    .command("refresh")
    .description("Refresh memory staleness against the current graph")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .option("--graph <dir>", "graph directory", ".cortex/graph")
    .action((options) => {
      try {
        const result = refreshMemory({ memoryDir: options.memory, graphDir: options.graph });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const patch = program
    .command("patch")
    .description("Validate proposed patches before generation/apply workflows exist");

  patch
    .command("validate")
    .description("Validate a diff against proposal scope and capability constraints")
    .requiredOption("--proposal <id>", "proposal id")
    .requiredOption("--diff <file>", "diff or patch file")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--capability <file>", "capability token JSON file")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .option("--out <file>", "validation output file")
    .action((options) => {
      try {
        const result = validatePatch({
          proposalsDir: options.proposals,
          proposalId: options.proposal,
          diff: options.diff,
          capabilityPath: options.capability,
          actor: options.actor,
          out: options.out,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        if (result.status === "blocked") process.exitCode = 1;
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const compliance = program
    .command("compliance")
    .description("Parse architecture contracts and check repository compliance");

  compliance
    .command("check")
    .option("--repo <path>", "repository path", ".")
    .option("--adr <dir>", "ADR markdown directory", "docs/decisions")
    .option("--nfr <dir>", "NFR markdown directory")
    .option("--graph <dir>", "graph directory", ".cortex/graph")
    .option("--contracts <dir>", "contracts output directory", ".cortex/contracts")
    .option("--out <file>", "compliance report output", ".cortex/reports/architecture-compliance.json")
    .action((options) => {
      try {
        const report = checkArchitectureCompliance({
          repo: options.repo,
          adrDir: options.adr,
          nfrDir: options.nfr,
          graphDir: options.graph,
          contractsDir: options.contracts,
          out: options.out,
        });
        process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  // Detector registry v2 commands
  compliance
    .command("detectors")
    .description("List available compliance detectors (v2 registry)");

  compliance
    .command("list-detectors")
    .description("List all detectors in the v2 registry")
    .option("--category <category>", "filter by category: security, resilience, architecture, data")
    .action((options) => {
      try {
        let detectors = Object.entries(DETECTOR_REGISTRY).map(([id, config]) => ({
          id,
          version: config.version,
          category: config.category,
          description: config.description,
        }));

        if (options.category) {
          detectors = detectors.filter(d => d.category === options.category);
        }

        process.stdout.write(`${JSON.stringify({ detectors }, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  compliance
    .command("run-detector")
    .description("Run a specific detector against architecture facts")
    .requiredOption("--detector <id>", "detector identifier")
    .option("--facts <file>", "architecture facts JSON file", ".cortex/graph/facts.json")
    .action((options) => {
      try {
        const facts = existsSync(options.facts) ? readJsonSync(options.facts) : { facts: [] };
        const result = evaluateDetector(options.detector, facts);
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  compliance
    .command("run-all")
    .description("Run all v2 detectors against architecture facts")
    .option("--facts <file>", "architecture facts JSON file", ".cortex/graph/facts.json")
    .option("--category <category>", "filter by category: security, resilience, architecture, data")
    .option("--detector <id>", "run specific detector(s) (comma-separated)")
    .action((options) => {
      try {
        const facts = existsSync(options.facts) ? readJsonSync(options.facts) : { facts: [] };
        const detectorIds = options.detector ? options.detector.split(",") : undefined;
        const result = runDetectors({
          facts,
          detectorIds,
          category: options.category,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const feature = program
    .command("feature")
    .description("Plan feature work from graph, facts, patterns, and contracts");

  feature
    .command("plan <task>")
    .requiredOption("--target <symbol>", "target graph symbol id")
    .option("--graph <dir>", "graph directory", ".cortex/graph")
    .option("--patterns <dir>", "pattern package directory", ".cortex/patterns")
    .option("--compliance <file>", "compliance report path", ".cortex/reports/architecture-compliance.json")
    .option("--out <file>", "feature plan output", ".cortex/feature-plan.json")
    .option("--no-slices", "disable implementation slices generation")
    .action((task, options) => {
      try {
        const result = createFeaturePlan({
          task,
          target: options.target,
          graphDir: options.graph,
          patternsDir: options.patterns,
          complianceReport: options.compliance,
          out: options.out,
          includeSlices: options.slices !== false,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const pattern = program
    .command("pattern")
    .description("Extract reusable architecture patterns");

  pattern
    .command("extract")
    .requiredOption("--source-service <name>", "source service or component name")
    .option("--target-service <name>", "target service name (enables v2 features)")
    .option("--graph <dir>", "graph directory", ".cortex/graph")
    .option("--out <file>", "pattern package output", ".cortex/patterns/pattern.json")
    .action((options) => {
      try {
        const result = extractPatternPackage({
          sourceService: options.sourceService,
          targetService: options.targetService,
          graphDir: options.graph,
          out: options.out,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const service = program
    .command("service")
    .description("Create service implementation blueprints from patterns");

  service
    .command("blueprint")
    .requiredOption("--name <name>", "new service name")
    .requiredOption("--from-pattern <file>", "pattern package JSON file")
    .option("--generate-tasks", "generate executable task list")
    .option("--out <file>", "service blueprint output", ".cortex/blueprints/service-blueprint.json")
    .action((options) => {
      try {
        const result = createServiceBlueprint({
          name: options.name,
          fromPattern: options.fromPattern,
          generateTasks: options.generateTasks === true,
          out: options.out,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const evalCommand = program
    .command("eval")
    .description("Run golden Cortex evaluation suites");

  evalCommand
    .command("run")
    .requiredOption("--suite <dir>", "evaluation suite directory")
    .option("--out <file>", "evaluation result output", ".cortex/eval/results.json")
    .action((options) => {
      try {
        const result = runEvaluationSuite({ suiteDir: options.suite, out: options.out });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        if (result.summary.failed > 0) process.exitCode = 1;
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  return program;
}

export function runCli(argv = process.argv) {
  createProgram().parse(argv);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli();
}
