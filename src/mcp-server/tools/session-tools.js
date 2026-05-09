import { z } from "zod";
import { FileSessionStore } from "../../core/session/file-store.js";

function sessionReviewSummary(session) {
  const verificationEvents = Array.isArray(session?.events)
    ? session.events.filter(event => event.type === "verification")
    : [];
  const latestVerification = verificationEvents.at(-1) || null;
  return {
    eventCount: Array.isArray(session?.events) ? session.events.length : 0,
    verificationCount: verificationEvents.length,
    latestVerificationStatus: latestVerification?.verificationStatus || latestVerification?.result?.status || null,
    latestReviewSummary: latestVerification?.reviewSummary || latestVerification?.result?.proposalStatus?.review_summary || null,
  };
}

export function registerSessionTools(server, repoPath) {
  const store = new FileSessionStore(repoPath);

  server.registerTool(
    "create_session",
    {
      description: "Creates a new Cortex session for tracking tasks, events, and memory.",
      inputSchema: {
        metadata: z.record(z.any()).optional().describe("Optional metadata for the session")
      },
    },
    async ({ metadata }) => {
      const session = await store.createSession(metadata || {});
      return {
        content: [{ type: "text", text: JSON.stringify(session, null, 2) }]
      };
    }
  );

  server.registerTool(
    "get_session",
    {
      description: "Retrieves a Cortex session by ID.",
      inputSchema: {
        sessionId: z.string().describe("The ID of the session to retrieve")
      },
    },
    async ({ sessionId }) => {
      const session = await store.getSession(sessionId);
      if (!session) {
        throw new Error(`Session ${sessionId} not found`);
      }
      return {
        content: [{ type: "text", text: JSON.stringify({
          ...session,
          reviewSummary: sessionReviewSummary(session),
        }, null, 2) }]
      };
    }
  );

  server.registerTool(
    "list_sessions",
    {
      description: "Lists all Cortex sessions in the current repository.",
    },
    async () => {
      const sessions = await store.listSessions();
      return {
        content: [{ type: "text", text: JSON.stringify(sessions, null, 2) }]
      };
    }
  );

  server.registerTool(
    "resume_session",
    {
      description: "Resumes an existing Cortex session by ID.",
      inputSchema: {
        sessionId: z.string().describe("The ID of the session to resume")
      },
    },
    async ({ sessionId }) => {
      const session = await store.getSession(sessionId);
      if (!session) {
        throw new Error(`Session ${sessionId} not found`);
      }
      // Resuming might involve updating status or timestamp
      const updated = await store.updateSession(sessionId, { status: "active" });
      return {
        content: [{ type: "text", text: JSON.stringify({
          ...updated,
          reviewSummary: sessionReviewSummary(updated),
        }, null, 2) }]
      };
    }
  );
}
