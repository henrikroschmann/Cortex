import { loadGraph } from "../../core/graph/load-graph.js";
import { buildContextPack } from "../../core/context-pack.js";
import { buildTaskEnvelope, getSkillWithContext, listSkills } from "../../core/task-orchestrator.js";
import { traceImpact } from "../../tools/trace-impact/index.js";
import { compactImpact } from "../../tools/trace-impact/compact.js";

export function registerGraphContextCommands(program) {
  program
    .command("trace-impact <symbol>")
    .option("--graph <dir>", "graph directory", ".cortex/graph")
    .option("--max-depth <n>", "maximum traversal depth", value => Number.parseInt(value, 10), 4)
    .option("--min-confidence <n>", "minimum path confidence", value => Number.parseFloat(value), 0.1)
    .option("--direction <mode>", "traversal direction: forward, reverse, or both", "forward")
    .option("--strict", "refuse stale or dirty graph data", false)
    .option("--compact", "bounded ranked response for agent use", false)
    .option("--max-results <n>", "compact result count", Number, 20)
    .option("--budget-tokens <n>", "compact estimated response token budget", Number, 2000)
    .option("--max-edges <n>", "maximum edge examinations", Number)
    .option("--no-evidence", "omit compact evidence paths")
    .action((symbol, options) => {
      try {
        const graph = loadGraph(options.graph);
        const trace = options.compact ? compactImpact : traceImpact;
        const result = trace(graph, symbol, {
          maxResults:options.maxResults,budgetTokens:options.budgetTokens,includeEvidence:options.evidence,
          maxEdges:options.maxEdges ?? (options.compact ? 3000 : 20000),
          maxDepth: options.maxDepth,
          minConfidence: options.minConfidence,
          direction: options.direction,
          strict: options.strict,
        });

        process.stdout.write(`${JSON.stringify(result, null, options.compact ? 0 : 2)}\n`);
        if (result.errors.length > 0) {
          process.exit(1);
        }
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const context = program
    .command("context")
    .description("Context-pack workflows and budget-aware context commands");

  context
    .argument("[task]")
    .option("--graph <dir>", "graph directory", ".cortex/graph")
    .option("--capability <file>", "capability token JSON file")
    .option("--out <file>", "context pack output file", ".cortex/context/ctx.json")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .option("--audit-log <file>", "authorization audit log path")
    .option("--memory <dir>", "approved memory directory")
    .action((task, options) => {
      try {
        if (!task) {
          process.stderr.write("ERROR context task is required unless a subcommand is used\n");
          process.exit(1);
        }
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
}
