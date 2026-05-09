import { z } from "zod";
import { FileSessionStore } from "../../core/session/file-store.js";
import { buildTaskEnvelope } from "../../core/task-orchestrator.js";
import { getProposalStatus, runProposalVerification } from "../../core/proposal.js";
import path from "node:path";

export function registerWorkflowTools(server, repoPath) {
  const store = new FileSessionStore(repoPath);

  server.registerTool(
    "advance_session",
    {
      description: "Advances the session to the next step, returning an execution packet with context and guidance.",
      inputSchema: {
        sessionId: z.string().describe("The session ID"),
        task: z.string().describe("The task to advance"),
        mode: z.string().describe("The workflow mode (plan, run, fix, implement)")
      },
    },
    async ({ sessionId, task, mode }) => {
      const session = await store.getSession(sessionId);
      if (!session) {
        throw new Error(`Session ${sessionId} not found`);
      }

      const envelope = await buildTaskEnvelope({ task, repoPath, mode });
      
      const executionPacket = {
        sessionId,
        intentSummary: envelope.intentSummary,
        tier: envelope.tier,
        selectedTier: envelope.selectedTier,
        suggestedSkill: envelope.suggestedSkill,
        routingMetadata: envelope.routingMetadata || null,
        relevantFiles: envelope.artifacts.map(a => a.path),
        budget: envelope.budget || null,
        selectedContextPlan: envelope.selectedContextPlan || null,
        repomixDecision: envelope.selectedContextPlan?.repomixDecision || null,
        budgetWarnings: envelope.budgetWarnings || [],
        escalationGuidance: envelope.selectedContextPlan?.escalation?.guidance || envelope.escalationGuidance || null,
        constraints: [],
        verificationHints: [
          envelope.tier === "tier-4-review"
            ? "Prefer review and verification loops before escalating further."
            : "Stay on the routed tier unless verification evidence requires broader review context.",
        ],
      };

      await store.addEvent(sessionId, {
        type: "advance",
        task,
        mode,
        executionPacket
      });

      return {
        content: [{ type: "text", text: JSON.stringify(executionPacket, null, 2) }]
      };
    }
  );

  server.registerTool(
    "submit_node_result",
    {
      description: "Submits the result of a task or node execution to the session history.",
      inputSchema: {
        sessionId: z.string().describe("The session ID"),
        nodeId: z.string().describe("The ID of the node/task"),
        result: z.record(z.any()).describe("The execution result object")
      },
    },
    async ({ sessionId, nodeId, result }) => {
      const event = await store.addEvent(sessionId, {
        type: "node_result",
        nodeId,
        result
      });
      return {
        content: [{ type: "text", text: JSON.stringify(event, null, 2) }]
      };
    }
  );

  server.registerTool(
    "run_verification",
    {
      description: "Runs verification for a session or proposal.",
      inputSchema: {
        sessionId: z.string().describe("The session ID"),
        proposalId: z.string().describe("The ID of the proposal to verify"),
        diffPath: z.string().optional().describe("Optional path to the diff/patch file"),
        proposalsDir: z.string().optional().default(".cortex/proposals").describe("Proposal directory root"),
        repoPath: z.string().optional().describe("Path to target repository"),
        timeoutMs: z.number().optional().default(120000).describe("Command timeout in milliseconds"),
        capabilityPath: z.string().optional().describe("Path to capability token JSON file"),
        actor: z.string().optional().describe("Actor ID (defaults to token actor)")
      },
    },
    async ({ sessionId, proposalId, diffPath, proposalsDir, repoPath: requestedRepoPath, timeoutMs, capabilityPath, actor }) => {
      const resolvedRepo = path.resolve(requestedRepoPath || repoPath);
      const resolvedProposalsDir = path.resolve(resolvedRepo, proposalsDir);
      const verificationResult = runProposalVerification({
        proposalsDir: resolvedProposalsDir,
        proposalId,
        repoPath: resolvedRepo,
        timeoutMs,
        capabilityPath: capabilityPath ? path.resolve(resolvedRepo, capabilityPath) : undefined,
        actor,
      });
      const proposalStatus = getProposalStatus({ proposalsDir: resolvedProposalsDir, proposalId });
      const result = {
        proposalId,
        status: verificationResult.status,
        verification: verificationResult,
        proposalStatus,
      };

      await store.addEvent(sessionId, {
        type: "verification",
        proposalId,
        diffPath,
        result,
        verificationStatus: verificationResult.status,
        reviewSummary: proposalStatus.review_summary || null,
      });

      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
      };
    }
  );

  server.registerTool(
    "request_approval",
    {
      description: "Requests human approval for a specific change or proposal.",
      inputSchema: {
        sessionId: z.string().describe("The session ID"),
        proposalId: z.string().describe("The ID of the proposal requiring approval"),
        reason: z.string().describe("Reason for the approval request")
      },
    },
    async ({ sessionId, proposalId, reason }) => {
      const event = await store.addEvent(sessionId, {
        type: "approval_request",
        proposalId,
        reason,
        status: "pending"
      });
      return {
        content: [{ type: "text", text: JSON.stringify(event, null, 2) }]
      };
    }
  );

  server.registerTool(
    "record_user_decision",
    {
      description: "Records a human decision (approve/reject) for an approval request.",
      inputSchema: {
        sessionId: z.string().describe("The session ID"),
        requestId: z.string().describe("The ID of the approval request"),
        decision: z.enum(["approve", "reject"]).describe("The human decision"),
        comment: z.string().optional().describe("Optional comment from the human")
      },
    },
    async ({ sessionId, requestId, decision, comment }) => {
      const event = await store.addEvent(sessionId, {
        type: "user_decision",
        requestId,
        decision,
        comment
      });
      return {
        content: [{ type: "text", text: JSON.stringify(event, null, 2) }]
      };
    }
  );
}
