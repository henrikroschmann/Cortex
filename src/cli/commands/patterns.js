import { createServiceBlueprint, extractPatternPackage } from "../../core/patterns.js";

export function registerPatternCommands(program) {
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
}
