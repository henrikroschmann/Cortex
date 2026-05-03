export { createProgram, runCli } from "./cli/program.js";

if (import.meta.url === `file://${process.argv[1]}`) {
  const { runCli } = await import("./cli/program.js");
  runCli();
}
