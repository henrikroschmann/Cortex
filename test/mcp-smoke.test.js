import { test } from "node:test";
import assert from "node:assert";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MCP_SERVER_PATH = path.join(__dirname, "..", "src", "mcp-server", "index.js");

function waitForOutput(getOutput, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();

    const check = () => {
      const output = getOutput();

      if (predicate(output)) {
        resolve(output);
        return;
      }

      if (Date.now() - started > timeoutMs) {
        reject(new Error(`Timed out waiting for MCP output. Received:\n${output}`));
        return;
      }

      setTimeout(check, 50);
    };

    check();
  });
}

test("MCP server smoke test", async (t) => {
  await t.test("server starts and responds to list_tools", async () => {
    const child = spawn(process.execPath, [MCP_SERVER_PATH], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    child.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    let stderr = "";
    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    // Send initialize request
    const initRequest = {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "test", version: "1.0.0" },
      },
    };
    child.stdin.write(JSON.stringify(initRequest) + "\n");

    await waitForOutput(() => stdout, output => output.includes("\"id\":1"));

    const initializedNotification = {
      jsonrpc: "2.0",
      method: "notifications/initialized",
      params: {},
    };
    child.stdin.write(JSON.stringify(initializedNotification) + "\n");

    // Send list_tools request
    const listToolsRequest = {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {},
    };
    child.stdin.write(JSON.stringify(listToolsRequest) + "\n");

    await waitForOutput(() => stdout, output => output.includes("\"id\":2"));

    child.kill();

    assert.ok(stdout.includes("route_task"), "Should include route_task tool");
    assert.ok(stdout.includes("analyze_repo"), "Should include analyze_repo tool");
    assert.ok(stdout.includes("load_context"), "Should include load_context tool");
    assert.ok(stdout.includes("create_session"), "Should include create_session tool");
    
    // New tools
    assert.ok(stdout.includes("trace_impact"), "Should include trace_impact tool");
    assert.ok(stdout.includes("build_context_pack"), "Should include build_context_pack tool");
    assert.ok(stdout.includes("create_proposal"), "Should include create_proposal tool");
    assert.ok(stdout.includes("check_compliance"), "Should include check_compliance tool");
    assert.ok(stdout.includes("plan_feature"), "Should include plan_feature tool");
    
    assert.ok(stderr.includes("Cortex MCP server started"), "Should log startup to stderr");
  });
});
