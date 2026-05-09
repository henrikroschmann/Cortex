import { runEvaluationSuite } from "../../core/eval-harness.js";

export function registerEvalCommands(program) {
  const evalCommand = program
    .command("eval")
    .description("Run golden Cortex evaluation suites");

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
