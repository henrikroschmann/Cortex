import fsExtra from "fs-extra";
const { existsSync, readJsonSync } = fsExtra;
import { checkArchitectureCompliance } from "../../core/compliance.js";
import { createFeaturePlan } from "../../core/feature-plan.js";
import { runDetectors, evaluateDetector, DETECTOR_REGISTRY } from "../../core/compliance-detectors-v2.js";

export function registerCompliancePlanningCommands(program) {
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
}
