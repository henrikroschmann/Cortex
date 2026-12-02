import fsExtra from "fs-extra";
const { existsSync, readJsonSync, writeFileSync } = fsExtra;
import { resolve } from "path";
import { analyzeRepo } from "../../lib/analyze-repo.js";
import { captureAnalysisSubject } from "../../core/analysis-subject.js";
import { ensureRepomix } from "../../core/tool-installer.js";
import { selectTier, getTierArtifacts } from "../../core/task-routing.js";
import { generateMarkdown } from "./shared.js";

export function registerAnalyzeCommands(program) {
  program.command("worktree-subject")
    .description("Compute bounded local source fingerprint; no source content returned")
    .option("--repo <path>", "repository root", ".")
    .action(options => process.stdout.write(JSON.stringify(captureAnalysisSubject(options.repo))+"\n"));
  program
    .command("analyze <repoPath>")
    .option("-o, --out <dir>", "output directory", ".cortex")
    .option("-t, --tier <task>", "task description to extract context tier")
    .option("-f, --format <format>", "output format: json, markdown, or both", "both")
    .option("--profile <profile>", "context window profile for tier extraction", "local-32k")
    .option("--budget <tokens>", "optional explicit context budget for tier extraction")
    .option("--msbuild-project <path>", "explicit local .sln or .csproj for trusted project-aware semantic analysis")
    .option("--trust-msbuild", "authorize repository-controlled MSBuild evaluation; no sandbox")
    .option("--semantic-csharp", "opt-in source-only C# compiler analysis; no MSBuild evaluation")
    .option("--repomix", "explicitly generate full and compressed RepoMix packs")
    .option("--install-tools", "explicitly allow installation of missing RepoMix tools")
    .option("--no-install", "prohibit tool installation (overrides --install-tools)")
    .option("--skip-repomix", "skip RepoMix pack generation and write placeholder pack artifacts")
    .action(async (repoPath, options) => {
      const out = resolve(options.out);

      try {
        const skipRepomix = options.skipRepomix === true || options.repomix !== true;
        if (options.installTools === true && options.install !== false && !skipRepomix) {
          await ensureRepomix({ log: msg => process.stderr.write(msg + "\n") });
        }

        await analyzeRepo(repoPath, out, {
          stdio: "inherit",
          skipRepomix,
          semanticCsharp:options.semanticCsharp===true,
          msbuildProject:options.msbuildProject,
          trustMsbuild:options.trustMsbuild===true,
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
          const { tierData, artifacts, budget, selectedContextPlan } = getTierArtifacts(manifest, tier, {
            task: options.tier,
            modelProfile: options.profile,
            budgetTokens: options.budget ? Number.parseInt(options.budget, 10) : undefined,
          });
          const totalTokens = artifacts.reduce((sum, a) => sum + a.estimatedTokens, 0);

          const result = {
            task: options.tier,
            selectedTier: tier,
            estimatedTokens: totalTokens,
            sizeBytes: tierData?.sizeBytes ?? artifacts.reduce((sum, a) => sum + (a.sizeBytes ?? 0), 0),
            artifacts,
            tierDefinition: tierData,
            budget,
            selectedContextPlan,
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
          process.stdout.write(`Estimated Size: ${(result.sizeBytes || 0).toLocaleString()} bytes\n`);
          process.stdout.write(`Artifacts: ${artifacts.length}\n`);
          if (result.budget?.localInferenceProfile) {
            process.stdout.write(`Local Profile: ${result.budget.localInferenceProfile}\n`);
          }
          if (result.selectedContextPlan?.strategy) {
            process.stdout.write(`Context Strategy: ${result.selectedContextPlan.strategy}\n`);
          }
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
}
