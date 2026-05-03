import { z } from "zod";
import path from "node:path";
import { loadGraph } from "../../core/graph/load-graph.js";
import { buildContextPack } from "../../core/context-pack.js";
import { traceImpact } from "../../tools/trace-impact/index.js";

export function registerGraphTools(server, defaultRepoPath) {
  server.registerTool(
    "trace_impact",
    {
      description: "Traces the impact of a symbol throughout the repository graph.",
      inputSchema: {
        symbol: z.string().describe("The ID of the symbol to trace"),
        repoPath: z.string().optional().describe("Path to target repository"),
        graphDir: z.string().optional().default(".cortex/graph").describe("Graph directory relative to repoPath"),
        maxDepth: z.number().optional().default(4).describe("Maximum traversal depth"),
        minConfidence: z.number().optional().default(0.1).describe("Minimum path confidence"),
        direction: z.enum(["forward", "reverse", "both"]).optional().default("forward").describe("Traversal direction"),
        strict: z.boolean().optional().default(false).describe("Refuse stale or dirty graph data")
      },
    },
    async ({ symbol, repoPath, graphDir, maxDepth, minConfidence, direction, strict }) => {
      const resolvedRepo = path.resolve(repoPath || defaultRepoPath);
      const resolvedGraphDir = path.resolve(resolvedRepo, graphDir);
      
      const graph = loadGraph(resolvedGraphDir, { repoRoot: resolvedRepo });
      const result = traceImpact(graph, symbol, {
        maxDepth,
        minConfidence,
        direction,
        strict,
      });

      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  server.registerTool(
    "build_context_pack",
    {
      description: "Builds a capability-gated context pack for a specific task.",
      inputSchema: {
        task: z.string().describe("Natural-language task description"),
        repoPath: z.string().optional().describe("Path to target repository"),
        graphDir: z.string().optional().default(".cortex/graph").describe("Graph directory relative to repoPath"),
        capabilityPath: z.string().optional().describe("Path to capability token JSON file"),
        out: z.string().optional().describe("Optional output path for the context pack file"),
        actor: z.string().optional().describe("Actor ID (defaults to token actor)"),
        auditLog: z.string().optional().describe("Optional authorization audit log path"),
        memoryDir: z.string().optional().describe("Optional approved memory directory")
      },
    },
    async ({ task, repoPath, graphDir, capabilityPath, out, actor, auditLog, memoryDir }) => {
      const resolvedRepo = path.resolve(repoPath || defaultRepoPath);
      const resolvedGraphDir = path.resolve(resolvedRepo, graphDir);
      
      const pack = buildContextPack({
        task,
        graphDir: resolvedGraphDir,
        capabilityPath: capabilityPath ? path.resolve(resolvedRepo, capabilityPath) : undefined,
        out: out ? path.resolve(resolvedRepo, out) : undefined,
        actor,
        auditLog: auditLog ? path.resolve(resolvedRepo, auditLog) : undefined,
        memoryDir: memoryDir ? path.resolve(resolvedRepo, memoryDir) : undefined,
      });

      return {
        content: [{ type: "text", text: JSON.stringify(pack, null, 2) }]
      };
    }
  );
}
