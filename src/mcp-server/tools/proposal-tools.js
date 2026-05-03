import { z } from "zod";
import path from "node:path";
import { 
  createProposalSkeleton, 
  readProposal, 
  runProposalVerification,
  getProposalStatus
} from "../../core/proposal.js";

export function registerProposalTools(server, defaultRepoPath) {
  server.registerTool(
    "create_proposal",
    {
      description: "Creates an evidence-first proposal skeleton for a change task.",
      inputSchema: {
        task: z.string().describe("Natural-language task description"),
        target: z.string().describe("The ID of the target symbol in the graph"),
        repoPath: z.string().optional().describe("Path to target repository"),
        graphDir: z.string().optional().default(".cortex/graph").describe("Graph directory relative to repoPath"),
        capabilityPath: z.string().optional().describe("Path to capability token JSON file"),
        outDir: z.string().optional().default(".cortex/proposals").describe("Proposal directory root"),
        actor: z.string().optional().describe("Actor ID (defaults to token actor)"),
        maxDepth: z.number().optional().default(4).describe("Maximum trace-impact traversal depth"),
        minConfidence: z.number().optional().default(0.1).describe("Minimum path confidence"),
        direction: z.enum(["forward", "reverse", "both"]).optional().default("both").describe("Trace-impact traversal direction")
      },
    },
    async ({ task, target, repoPath, graphDir, capabilityPath, outDir, actor, maxDepth, minConfidence, direction }) => {
      const resolvedRepo = path.resolve(repoPath || defaultRepoPath);
      const resolvedGraphDir = path.resolve(resolvedRepo, graphDir);
      
      const proposal = createProposalSkeleton({
        task,
        target,
        graphDir: resolvedGraphDir,
        capabilityPath: capabilityPath ? path.resolve(resolvedRepo, capabilityPath) : undefined,
        outDir: outDir ? path.resolve(resolvedRepo, outDir) : undefined,
        actor,
        maxDepth,
        minConfidence,
        direction,
      });

      return {
        content: [{ type: "text", text: JSON.stringify(proposal, null, 2) }]
      };
    }
  );

  server.registerTool(
    "get_proposal",
    {
      description: "Retrieves a proposal and its associated artifacts by ID.",
      inputSchema: {
        proposalId: z.string().describe("The ID of the proposal"),
        repoPath: z.string().optional().describe("Path to target repository"),
        proposalsDir: z.string().optional().default(".cortex/proposals").describe("Proposal directory root")
      },
    },
    async ({ proposalId, repoPath, proposalsDir }) => {
      const resolvedRepo = path.resolve(repoPath || defaultRepoPath);
      const resolvedProposalsDir = path.resolve(resolvedRepo, proposalsDir);
      
      const result = readProposal({ proposalsDir: resolvedProposalsDir, proposalId });
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  server.registerTool(
    "get_proposal_status",
    {
      description: "Retrieves the current approval and verification status of a proposal.",
      inputSchema: {
        proposalId: z.string().describe("The ID of the proposal"),
        repoPath: z.string().optional().describe("Path to target repository"),
        proposalsDir: z.string().optional().default(".cortex/proposals").describe("Proposal directory root")
      },
    },
    async ({ proposalId, repoPath, proposalsDir }) => {
      const resolvedRepo = path.resolve(repoPath || defaultRepoPath);
      const resolvedProposalsDir = path.resolve(resolvedRepo, proposalsDir);
      
      const result = getProposalStatus({ proposalsDir: resolvedProposalsDir, proposalId });
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  server.registerTool(
    "verify_proposal",
    {
      description: "Runs the verification plan for a specific proposal.",
      inputSchema: {
        proposalId: z.string().describe("The ID of the proposal"),
        repoPath: z.string().optional().describe("Path to target repository"),
        proposalsDir: z.string().optional().default(".cortex/proposals").describe("Proposal directory root"),
        timeoutMs: z.number().optional().default(120000).describe("Command timeout in milliseconds"),
        capabilityPath: z.string().optional().describe("Path to capability token JSON file"),
        actor: z.string().optional().describe("Actor ID (defaults to token actor)")
      },
    },
    async ({ proposalId, repoPath, proposalsDir, timeoutMs, capabilityPath, actor }) => {
      const resolvedRepo = path.resolve(repoPath || defaultRepoPath);
      const resolvedProposalsDir = path.resolve(resolvedRepo, proposalsDir);
      
      const result = runProposalVerification({
        proposalsDir: resolvedProposalsDir,
        proposalId,
        repoPath: resolvedRepo,
        timeoutMs,
        capabilityPath: capabilityPath ? path.resolve(resolvedRepo, capabilityPath) : undefined,
        actor
      });

      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    }
  );
}
