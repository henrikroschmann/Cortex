import fsExtra from "fs-extra";
const { existsSync } = fsExtra;
import { resolve } from "path";
import { loadGraph } from "../../core/graph/load-graph.js";
import { discoverTargets } from "../../core/context/discovery.js";
import { readPublishedManifest } from "../../core/analysis-snapshot.js";
import { analyzerIdentity,sameAnalyzerIdentity } from "../../core/analyzer-identity.js";
import { buildContextAuditReport, buildTokenLedger } from "../../core/context/reporting.js";
import { classifyTaskIntent, getTierArtifacts } from "../../core/task-routing.js";

function readManifest(repoPath, outDir = ".cortex") {
  const manifestPath = resolve(repoPath, outDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    throw new Error(`manifest.json not found at ${manifestPath}`);
  }
  const manifest=readPublishedManifest(manifestPath);
  if(manifest.generationId&&!sameAnalyzerIdentity(manifest.analyzer,analyzerIdentity()))throw Error("Analysis analyzer identity missing or incompatible; rebuild analysis");
  return { manifestPath, manifest };
}

export function registerContextCommands(program) {
  const context = program.commands.find(command => command.name() === "context")
    || program.command("context").description("Budget-aware context selection and auditing");

  context
    .command("select <task>")
    .option("--repo <path>", "repository path", ".")
    .option("--brain <dir>", "analysis output directory", ".cortex")
    .option("--tier <tier>", "explicit requested tier")
    .option("--profile <profile>", "context window profile", "local-32k")
    .option("--budget <tokens>", "optional explicit budget in tokens")
    .action((task, options) => {
      const { manifest } = readManifest(options.repo, options.brain);
      const requestedTier = options.tier || classifyTaskIntent(task).tier;
      const { budget, selectedContextPlan } = getTierArtifacts(manifest, requestedTier, {
        task,
        modelProfile: options.profile,
        budgetTokens: options.budget ? Number.parseInt(options.budget, 10) : undefined,
      });

      process.stdout.write(`${JSON.stringify({
        task,
        requestedTier,
        selectedContextPlan,
        budget,
      }, null, 2)}\n`);
    });

  context
    .command("discover <task>")
    .option("--repo <path>", "repository path", ".")
    .option("--brain <dir>", "analysis output directory", ".cortex")
    .option("--max-results <n>", "maximum ranked graph targets", Number, 10)
    .option("--budget <tokens>", "estimated response budget", Number, 1200)
    .action((task,options)=>{
      const graph=loadGraph(resolve(options.repo,options.brain,"graph"),{repoRoot:options.repo});
      process.stdout.write(JSON.stringify(discoverTargets(graph,task,{maxResults:options.maxResults,budgetTokens:options.budget}))+"\n");
    });

  context
    .command("audit")
    .option("--repo <path>", "repository path", ".")
    .option("--brain <dir>", "analysis output directory", ".cortex")
    .action((options) => {
      const { manifest } = readManifest(options.repo, options.brain);
      const tokenLedger = buildTokenLedger(manifest);
      const audit = buildContextAuditReport(manifest, tokenLedger);
      process.stdout.write(`${JSON.stringify(audit, null, 2)}\n`);
    });
}

export default {
  registerContextCommands,
};
