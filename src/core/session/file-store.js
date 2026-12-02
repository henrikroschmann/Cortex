import fs from "fs-extra";
import path from "path";
import crypto from "crypto";
import { recordDirectory } from "../security/paths.js";

/**
 * File-based session store for Cortex.
 * Persists sessions as JSON files under .cortex/sessions/<sessionId>/
 */
export class FileSessionStore {
  constructor(repoPath = ".") {
    this.repoPath = path.resolve(repoPath);
    this.sessionsDir = path.join(this.repoPath, ".cortex", "sessions");
  }

  async ensureSessionsDir() {
    await fs.ensureDir(this.sessionsDir);
  }

  getSessionPath(sessionId) {
    return path.join(recordDirectory(this.sessionsDir, sessionId), "session.json");
  }

  async createSession(metadata = {}) {
    await this.ensureSessionsDir();
    const sessionId = crypto.randomUUID();
    const sessionDir = path.join(this.sessionsDir, sessionId);
    await fs.ensureDir(sessionDir);

    const session = {
      ...metadata,
      id: sessionId,
      repoPath: this.repoPath,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: "active",
      events: [],
      memory: []
    };

    await fs.writeJson(this.getSessionPath(sessionId), session, { spaces: 2 });
    return session;
  }

  async getSession(sessionId) {
    const sessionPath = this.getSessionPath(sessionId);
    if (!(await fs.pathExists(sessionPath))) {
      return null;
    }
    return await fs.readJson(sessionPath);
  }

  async listSessions() {
    if (!(await fs.pathExists(this.sessionsDir))) {
      return [];
    }
    const entries = await fs.readdir(this.sessionsDir, { withFileTypes: true });
    const sessions = [];
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const session = await this.getSession(entry.name);
        if (session) {
          sessions.push({
            id: session.id,
            createdAt: session.createdAt,
            updatedAt: session.updatedAt,
            status: session.status
          });
        }
      }
    }
    return sessions.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  }

  async updateSession(sessionId, updates) {
    const session = await this.getSession(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const updatedSession = {
      ...session,
      ...updates,
      id: session.id,
      repoPath: session.repoPath,
      updatedAt: new Date().toISOString()
    };

    await fs.writeJson(this.getSessionPath(sessionId), updatedSession, { spaces: 2 });
    return updatedSession;
  }

  async addEvent(sessionId, event) {
    const session = await this.getSession(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const newEvent = {
      timestamp: new Date().toISOString(),
      ...event
    };

    session.events.push(newEvent);
    session.updatedAt = new Date().toISOString();

    await fs.writeJson(this.getSessionPath(sessionId), session, { spaces: 2 });
    return newEvent;
  }

  async addMemory(sessionId, entry) {
    const session = await this.getSession(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const memoryEntry = {
      timestamp: new Date().toISOString(),
      ...entry
    };

    session.memory.push(memoryEntry);
    session.updatedAt = new Date().toISOString();

    await fs.writeJson(this.getSessionPath(sessionId), session, { spaces: 2 });
    return memoryEntry;
  }
}
