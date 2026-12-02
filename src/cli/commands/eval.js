import { readFileSync, statSync } from "node:fs";
import { scorePredictions } from "../../core/evaluation/calibration.js";
import { scoreGraphEdges } from "../../core/evaluation/graph-accuracy.js";
import { runEvaluationSuite } from "../../core/eval-harness.js";

export function registerEvalCommands(program) {
  const evalCommand = program
    .command("eval")
    .description("Run golden Cortex evaluation suites");

  const readInput = path => {
    if (statSync(path).size > 1024 * 1024) throw new Error("Evaluation input exceeds 1 MiB");
    return JSON.parse(readFileSync(path, "utf8"));
  };
  for (const [command, description, evaluate] of [
    ["calibrate", "Score recorded binary predictions", input => scorePredictions(input)],
    ["graph-accuracy", "Compare graph edges against an explicit oracle", input => scoreGraphEdges(input.expected, input.actual)]
  ]) {
    evalCommand.command(command + " <file>").description(description).action(file => {
      try {
        process.stdout.write(JSON.stringify(evaluate(readInput(file)), null, 2) + "\n");
      } catch (err) {
        process.stderr.write("ERROR " + err.message + "\n");
        process.exitCode = 1;
      }
    });
  }

  evalCommand
    .command("run")
    .requiredOption("--suite <dir>", "evaluation suite directory")
    .option("--out <file>", "evaluation result output", ".cortex/eval/results.json")
    .action(async (options) => {
      try {
        const result = await runEvaluationSuite({ suiteDir: options.suite, out: options.out });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        if (result.summary.failed > 0) process.exitCode = 1;
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });
}
