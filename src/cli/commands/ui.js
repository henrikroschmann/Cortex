import { startUiServer } from "../../core/ui/server.js";

export function registerUiCommands(program) {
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
}
