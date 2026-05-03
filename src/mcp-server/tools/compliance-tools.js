import { z } from "zod";
import path from "node:path";
import fs from "node:fs";
import { checkArchitectureCompliance } from "../../core/compliance/check.js";
import { createFeaturePlan } from "../../core/planning/feature-plan.js";
import { 
  runDetectors, 
  evaluateDetector, 
  DETECTOR_REGISTRY 
} from "../../core/compliance/detectors-v2.js";

export function registerComplianceTools(server, defaultRepoPath) {
  server.registerTool(
    "check_compliance",
    {
      description: "Checks repository compliance against architecture contracts (ADRs/NFRs).",
      inputSchema: {
        repoPath: z.string().optional().describe("Path to target repository"),
        adrDir: z.string().optional().default("docs/decisions").describe("ADR markdown directory"),
        nfrDir: z.string().optional().describe("NFR markdown directory"),
        graphDir: z.string().optional().default(".cortex/graph").describe("Graph directory relative to repoPath"),
        contractsDir: z.string().optional().default(".cortex/contracts").describe("Contracts output directory"),
        out: z.string().optional().default(".cortex/reports/architecture-compliance.json").describe("Compliance report output path")
      },
    },
    async ({ repoPath, adrDir, nfrDir, graphDir, contractsDir, out }) => {
      const resolvedRepo = path.resolve(repoPath || defaultRepoPath);
      
      const report = checkArchitectureCompliance({
        repo: resolvedRepo,
        adrDir,
        nfrDir,
        graphDir,
        contractsDir,
        out,
      });

      return {
        content: [{ type: "text", text: JSON.stringify(report, null, 2) }]
      };
    }
  );

  server.registerTool(
    "list_detectors",
    {
      description: "Lists available compliance detectors from the v2 registry.",
      inputSchema: {
        category: z.enum(["security", "resilience", "architecture", "data"]).optional().describe("Filter by category")
      },
    },
    async ({ category }) => {
      let detectors = Object.entries(DETECTOR_REGISTRY).map(([id, config]) => ({
        id,
        version: config.version,
        category: config.category,
        description: config.description,
      }));

      if (category) {
        detectors = detectors.filter(d => d.category === category);
      }

      return {
        content: [{ type: "text", text: JSON.stringify({ detectors }, null, 2) }]
      };
    }
  );

  server.registerTool(
    "run_detector",
    {
      description: "Runs a specific compliance detector against architecture facts.",
      inputSchema: {
        detectorId: z.string().describe("The ID of the detector to run"),
        repoPath: z.string().optional().describe("Path to target repository"),
        factsFile: z.string().optional().default(".cortex/graph/facts.json").describe("Architecture facts JSON file")
      },
    },
    async ({ detectorId, repoPath, factsFile }) => {
      const resolvedRepo = path.resolve(repoPath || defaultRepoPath);
      const resolvedFactsFile = path.resolve(resolvedRepo, factsFile);
      
      const facts = fs.existsSync(resolvedFactsFile) 
        ? JSON.parse(fs.readFileSync(resolvedFactsFile, "utf8")) 
        : { facts: [] };
        
      const result = evaluateDetector(detectorId, facts);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  server.registerTool(
    "run_all_detectors",
    {
      description: "Runs all registered compliance detectors against architecture facts.",
      inputSchema: {
        repoPath: z.string().optional().describe("Path to target repository"),
        factsFile: z.string().optional().default(".cortex/graph/facts.json").describe("Architecture facts JSON file"),
        category: z.enum(["security", "resilience", "architecture", "data"]).optional().describe("Filter by category"),
        detectorIds: z.array(z.string()).optional().describe("Run specific detector IDs (optional)")
      },
    },
    async ({ repoPath, factsFile, category, detectorIds }) => {
      const resolvedRepo = path.resolve(repoPath || defaultRepoPath);
      const resolvedFactsFile = path.resolve(resolvedRepo, factsFile);
      
      const facts = fs.existsSync(resolvedFactsFile) 
        ? JSON.parse(fs.readFileSync(resolvedFactsFile, "utf8")) 
        : { facts: [] };
        
      const result = runDetectors({
        facts,
        detectorIds,
        category,
      });

      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  server.registerTool(
    "plan_feature",
    {
      description: "Generates a feature plan based on graph analysis, compliance, and patterns.",
      inputSchema: {
        task: z.string().describe("Natural-language feature description"),
        target: z.string().describe("The ID of the target symbol in the graph"),
        repoPath: z.string().optional().describe("Path to target repository"),
        graphDir: z.string().optional().default(".cortex/graph").describe("Graph directory relative to repoPath"),
        patternsDir: z.string().optional().default(".cortex/patterns").describe("Pattern package directory"),
        complianceFile: z.string().optional().default(".cortex/reports/architecture-compliance.json").describe("Compliance report path"),
        out: z.string().optional().default(".cortex/feature-plan.json").describe("Feature plan output path"),
        includeSlices: z.boolean().optional().default(true).describe("Enable implementation slices generation")
      },
    },
    async ({ task, target, repoPath, graphDir, patternsDir, complianceFile, out, includeSlices }) => {
      const resolvedRepo = path.resolve(repoPath || defaultRepoPath);
      
      const result = createFeaturePlan({
        task,
        target,
        graphDir: path.resolve(resolvedRepo, graphDir),
        patternsDir: path.resolve(resolvedRepo, patternsDir),
        complianceReport: path.resolve(resolvedRepo, complianceFile),
        out: path.resolve(resolvedRepo, out),
        includeSlices,
      });

      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    }
  );
}
