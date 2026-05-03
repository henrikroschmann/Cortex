import { z } from "zod";
import { FileSessionStore } from "../../core/session/file-store.js";

export function registerMemoryTools(server, repoPath) {
  const store = new FileSessionStore(repoPath);

  server.registerTool(
    "list_session_events",
    {
      description: "Returns the chronological list of events for a given session.",
      inputSchema: {
        sessionId: z.string().describe("The session ID")
      },
    },
    async ({ sessionId }) => {
      const session = await store.getSession(sessionId);
      if (!session) {
        throw new Error(`Session ${sessionId} not found`);
      }
      return {
        content: [{ type: "text", text: JSON.stringify(session.events || [], null, 2) }]
      };
    }
  );

  server.registerTool(
    "list_session_memory",
    {
      description: "Returns the memory entries recorded for a given session.",
      inputSchema: {
        sessionId: z.string().describe("The session ID")
      },
    },
    async ({ sessionId }) => {
      const session = await store.getSession(sessionId);
      if (!session) {
        throw new Error(`Session ${sessionId} not found`);
      }
      return {
        content: [{ type: "text", text: JSON.stringify(session.memory || [], null, 2) }]
      };
    }
  );

  server.registerTool(
    "get_validation_profile",
    {
      description: "Returns the validation profile/rules for a session.",
      inputSchema: {
        sessionId: z.string().describe("The session ID")
      },
    },
    async ({ sessionId }) => {
      // Placeholder for actual validation profile logic
      const profile = {
        name: "default",
        rules: [
          { id: "no_path_escape", severity: "block" },
          { id: "dependency_review", severity: "review_required" }
        ]
      };
      return {
        content: [{ type: "text", text: JSON.stringify(profile, null, 2) }]
      };
    }
  );
}
