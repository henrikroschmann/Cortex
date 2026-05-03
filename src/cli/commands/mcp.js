import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MCP_SERVER_PATH = path.join(__dirname, "..", "..", "mcp-server", "index.js");

export function registerMcpCommands(program) {
  program
    .command("mcp")
    .description("Start the Cortex MCP server (stdio)")
    .action(() => {
      const child = spawn(process.execPath, [MCP_SERVER_PATH], {
        stdio: "inherit",
      });

      child.on("exit", (code) => {
        process.exit(code || 0);
      });

      process.on("SIGINT", () => {
        child.kill("SIGINT");
      });

      process.on("SIGTERM", () => {
        child.kill("SIGTERM");
      });
    });
}
