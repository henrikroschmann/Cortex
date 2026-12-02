import fsExtra from "fs-extra";
const { existsSync } = fsExtra;
import { resolve } from "path";
import { readPublishedManifest } from "../../core/analysis-snapshot.js";
import { buildContextAuditReport, buildTokenLedger } from "../../core/context/reporting.js";
import { classifyTaskIntent, getTierArtifacts } from "../../core/task-routing.js";

function readManifest(repoPath, outDir = ".cortex") {
  const manifestPath = resolve(repoPath, outDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    throw new Error(`manifest.json not found at ${manifestPath}`);
  }
  return { manifestPath, manifest: readPublishedManifest(manifestPath) };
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
