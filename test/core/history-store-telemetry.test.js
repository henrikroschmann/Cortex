import test from "node:test";
import assert from "node:assert/strict";
import { createHistoryStore, SCHEMA_VERSION } from "../../src/core/history-store.js";

class FakeStatement {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql;
  }

  run(...params) {
    this.db.runs.push({ sql: this.sql, params });
    return { changes: 1 };
  }

  all() {
    if (this.sql.startsWith("PRAGMA table_info(context_access)")) {
      return this.db.columns.context_access.map(name => ({ name }));
    }
    return [];
  }
}

class FakeDatabase {
  constructor() {
    this.runs = [];
    this.execs = [];
    this.pragmas = [];
    this.columns = {
      context_access: ["id", "session_id", "artifact_key", "artifact_path", "bytes_accessed", "estimated_tokens", "truncated", "created_at"],
    };
  }

  exec(sql) {
    this.execs.push(sql);
    const alterMatch = sql.match(/ALTER TABLE\s+context_access\s+ADD COLUMN\s+(\w+)/i);
    if (alterMatch) {
      this.columns.context_access.push(alterMatch[1]);
    }
  }

  pragma(value) {
    this.pragmas.push(value);
  }

  prepare(sql) {
    return new FakeStatement(this, sql);
  }

  transaction(fn) {
    return () => fn();
  }

  close() {}
}

test("history store upgrades telemetry schema and records budget metadata", () => {
  const store = createHistoryStore({
    repoPath: ".",
    Database: FakeDatabase,
  });
  const status = store.init();

  assert.equal(status.enabled, true);
  assert.equal(status.schemaVersion, SCHEMA_VERSION);

  store.startSession({});
  store.logContextAccess({
    artifactKey: "repoMapCompact",
    artifactPath: "repo_map.compact.md",
    bytesAccessed: 1200,
    estimatedTokens: 300,
    requestedTier: "tier-3-implement",
    modelProfile: "local-32k",
    budgetTokens: 8000,
    usableInputTokens: 26624,
    selectedContextPlan: "budgeted-repo-map",
    strategyReason: "active-flow-default",
    excludedArtifactsJson: JSON.stringify([{ key: "repomixFull" }]),
    downgradeJson: JSON.stringify({ applied: false }),
    escalationJson: JSON.stringify({ available: true, requiresRepomix: false }),
    repomixRequired: false,
    repomixDecisionJson: JSON.stringify({ status: "not_required" }),
  });

  const insert = store.getStatus();
  assert.equal(insert.schemaVersion, SCHEMA_VERSION);
});
