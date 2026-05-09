#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { routeTask, listSkills, getSkillWithContext } from "./route-task.js";
import { getContextBudget, loadContext } from "./load-context.js";
import { registerSessionTools } from "./tools/session-tools.js";
import { registerWorkflowTools } from "./tools/workflow-tools.js";
import { registerMemoryTools } from "./tools/memory-tools.js";
import { registerGraphTools } from "./tools/graph-tools.js";
import { registerProposalTools } from "./tools/proposal-tools.js";
import { registerComplianceTools } from "./tools/compliance-tools.js";
import { TASK_MODES } from "../core/task-orchestrator.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLI_PATH = path.join(__dirname, "..", "..", "cli", "index.js");

const server = new McpServer({
  name: "cortex",
  version: "0.1.6",
});

const modeSchema = z.enum(TASK_MODES);

// 1. route_task
server.registerTool(
  "route_task",
  {
        description: "Smart entry point. Checks freshness, auto-analyzes if needed, selects tier, suggests a skill, and returns context budget metadata.",
    inputSchema: {
      task: z.string().describe("Natural-language task"),
      repoPath: z.string().optional().default(".").describe("Path to target repository"),
      mode: modeSchema.optional().describe("Workflow mode: plan, run, fix, implement"),
      modelProfile: z.string().optional().describe("Context window profile, for example local-32k or cloud-200k"),
      budgetTokens: z.number().int().positive().optional().describe("Optional explicit context input budget in tokens"),
    },
  },
  async ({ task, repoPath, mode, modelProfile, budgetTokens }) => {
    const result = await routeTask(task, repoPath, mode, { modelProfile, budgetTokens });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
    };
  }
);

// 2. analyze_repo
server.registerTool(
  "analyze_repo",
  {
    description: "Runs the full Cortex analysis pipeline on repoPath.",
    inputSchema: {
      repoPath: z.string().describe("Path to target repository"),
      outDir: z.string().optional().describe("Optional output directory (defaults to .cortex)"),
      skipRepomix: z.boolean().optional().default(false).describe("Skip Repomix analysis"),
    },
  },
  async ({ repoPath, outDir, skipRepomix }) => {
    const resolvedRepo = path.resolve(repoPath);
    const args = ["analyze", resolvedRepo];
    if (outDir) args.push("--out", outDir);
    if (skipRepomix) args.push("--skip-repomix");

    const result = spawnSync(process.execPath, [CLI_PATH, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });

    return {
      content: [{ 
        type: "text", 
        text: JSON.stringify({
          success: result.status === 0,
          stdout: result.stdout,
          stderr: result.stderr
        }, null, 2) 
      }]
    };
  }
);

// 3. load_context
server.registerTool(
  "load_context",
  {
        description: "Reads artifact files for a selected tier. Enforces security and size constraints and returns budget metadata.",
    inputSchema: {
      repoPath: z.string().optional().default(".").describe("Path to target repository"),
      tier: z.string().describe("Context tier: tier-1-orient, tier-2-navigate, etc."),
      task: z.string().optional().describe("Optional task used to pick a budget-aware slice"),
      modelProfile: z.string().optional().describe("Context window profile, for example local-32k or cloud-200k"),
      budgetTokens: z.number().int().positive().optional().describe("Optional explicit context input budget in tokens"),
    },
  },
  async ({ repoPath, tier, task, modelProfile, budgetTokens }) => {
    const result = await loadContext(tier, repoPath, { task, modelProfile, budgetTokens });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
    };
  }
);

// 4. get_context_budget
server.registerTool(
  "get_context_budget",
  {
    description: "Returns machine-readable token/size/safety guidance for a selected context tier.",
    inputSchema: {
      repoPath: z.string().optional().default(".").describe("Path to target repository"),
      tier: z.string().describe("Context tier: tier-1-orient, tier-2-navigate, etc."),
      task: z.string().optional().describe("Optional task used to pick a recommended context strategy"),
      modelProfile: z.string().optional().describe("Context window profile, for example local-32k or cloud-200k"),
      budgetTokens: z.number().int().positive().optional().describe("Optional explicit context input budget in tokens"),
    },
  },
  async ({ repoPath, tier, task, modelProfile, budgetTokens }) => {
    const result = await getContextBudget(tier, repoPath, { task, modelProfile, budgetTokens });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
    };
  }
);

// 5. list_skills
server.registerTool(
  "list_skills",
  {
    description: "Lists installed Cortex skills/playbooks.",
    inputSchema: {
      repoPath: z.string().optional().default(".").describe("Path to target repository"),
    },
  },
  async ({ repoPath }) => {
    const result = await listSkills(repoPath);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
    };
  }
);

// 6. get_skill_with_context
server.registerTool(
  "get_skill_with_context",
  {
    description: "Returns skill guidance and merged context artifacts for a task.",
    inputSchema: {
      skillId: z.string().describe("The ID of the skill"),
      repoPath: z.string().describe("Path to target repository"),
      task: z.string().optional().describe("The task description"),
      mode: modeSchema.optional().describe("Workflow mode"),
    },
  },
  async ({ skillId, repoPath, task, mode }) => {
    const result = await getSkillWithContext(skillId, repoPath, task, mode);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
    };
  }
);

// Register Tool Categories
const defaultRepoPath = process.cwd();
registerSessionTools(server, defaultRepoPath);
registerWorkflowTools(server, defaultRepoPath);
registerMemoryTools(server, defaultRepoPath);
registerGraphTools(server, defaultRepoPath);
registerProposalTools(server, defaultRepoPath);
registerComplianceTools(server, defaultRepoPath);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("Cortex MCP server started (stdio)\n");
}

main().catch((err) => {
  process.stderr.write(`Fatal error: ${err.stack || err.message}\n`);
  process.exit(1);
});
