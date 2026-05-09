import crypto from "node:crypto";
import path from "node:path";
import { createRequire } from "node:module";
import fsExtra from "fs-extra";
const { ensureDirSync } = fsExtra;
const fs = { ensureDirSync };
const require = createRequire(import.meta.url);

const DEFAULT_RETENTION_DAYS = 30;
const DEFAULT_QUERY_LIMIT = 5;
const MAX_QUERY_LIMIT = 20;
const SCHEMA_VERSION = 4;

function toBoolean(value) {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value === 1;
    if (typeof value !== "string") return false;

    const normalized = value.trim().toLowerCase();
    return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

function isHistoryFeatureEnabled(options = {}) {
    if (Object.hasOwn(options, "enabled")) {
        return toBoolean(options.enabled);
    }

    const envValue = process.env.AGENT_BRAIN_HISTORY_ENABLED;
    if (envValue === undefined) {
        // Default-on history: if SQLite initialization fails, callers degrade gracefully.
        return true;
    }

    return toBoolean(envValue);
}

function resolveHistoryDbPath(repoPath = ".") {
    const resolvedRepo = path.resolve(repoPath);
    return path.join(resolvedRepo, ".cortex", "history.db");
}

function normalizeRetentionDays(retentionDays) {
    if (!Number.isFinite(retentionDays)) {
        return DEFAULT_RETENTION_DAYS;
    }

    const wholeDays = Math.floor(retentionDays);
    if (wholeDays < 1) {
        return 1;
    }

    return wholeDays;
}

function buildSessionId(repoPath) {
    const source = `${repoPath}:${process.pid}:${Date.now()}`;
    return crypto.createHash("sha256").update(source).digest("hex").slice(0, 16);
}

function getSqliteDriver(options = {}) {
    if (Object.hasOwn(options, "Database")) {
        return options.Database;
    }

    try {
        return require("better-sqlite3");
    } catch (err) {
        if (err && (err.code === "MODULE_NOT_FOUND" || /better-sqlite3/i.test(err.message || ""))) {
            return null;
        }
        throw err;
    }
}

function ensureColumn(db, tableName, columnName, columnDefinition) {
    const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
    if (columns.some(column => column.name === columnName)) return;
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`);
}

function initSchema(db) {
    db.exec(`
        CREATE TABLE IF NOT EXISTS sessions (
            session_id TEXT PRIMARY KEY,
            repo_path TEXT NOT NULL,
            branch TEXT,
            status TEXT NOT NULL DEFAULT 'active',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS task_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            task_text TEXT NOT NULL,
            mode TEXT,
            selected_tier TEXT,
            suggested_skill_id TEXT,
            intent_summary TEXT,
            execution_ms INTEGER,
            status TEXT NOT NULL DEFAULT 'recorded',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY(session_id) REFERENCES sessions(session_id)
        );

        CREATE INDEX IF NOT EXISTS idx_task_history_session_created
            ON task_history(session_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS decision_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            decision_type TEXT NOT NULL,
            query_text TEXT,
            rationale TEXT,
            result_json TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY(session_id) REFERENCES sessions(session_id)
        );

        CREATE INDEX IF NOT EXISTS idx_decision_log_session_created
            ON decision_log(session_id, created_at DESC);

        CREATE VIRTUAL TABLE IF NOT EXISTS decision_log_fts USING fts5(
            session_id UNINDEXED,
            decision_type,
            query_text,
            rationale,
            result_json,
            created_at UNINDEXED,
            tokenize='porter unicode61'
        );

        CREATE TABLE IF NOT EXISTS context_access (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            artifact_key TEXT,
            artifact_path TEXT,
            bytes_accessed INTEGER,
            estimated_tokens INTEGER,
            truncated INTEGER NOT NULL DEFAULT 0,
            requested_tier TEXT,
            model_profile TEXT,
            budget_tokens INTEGER,
            usable_input_tokens INTEGER,
            selected_context_plan TEXT,
            strategy_reason TEXT,
            excluded_artifacts_json TEXT,
            downgrade_json TEXT,
            escalation_json TEXT,
            repomix_required INTEGER,
            repomix_decision_json TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY(session_id) REFERENCES sessions(session_id)
        );

        CREATE INDEX IF NOT EXISTS idx_context_access_session_created
            ON context_access(session_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS artifact_versions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            repo_path TEXT NOT NULL,
            "commit" TEXT NOT NULL,
            branch TEXT,
            artifact_key TEXT,
            artifact_path TEXT,
            artifact_hash TEXT,
            artifact_size_bytes INTEGER,
            generated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_artifact_versions_repo_commit
            ON artifact_versions(repo_path, "commit", artifact_key);
    `);

    ensureColumn(db, "context_access", "requested_tier", "TEXT");
    ensureColumn(db, "context_access", "model_profile", "TEXT");
    ensureColumn(db, "context_access", "budget_tokens", "INTEGER");
    ensureColumn(db, "context_access", "usable_input_tokens", "INTEGER");
    ensureColumn(db, "context_access", "selected_context_plan", "TEXT");
    ensureColumn(db, "context_access", "strategy_reason", "TEXT");
    ensureColumn(db, "context_access", "excluded_artifacts_json", "TEXT");
    ensureColumn(db, "context_access", "downgrade_json", "TEXT");
    ensureColumn(db, "context_access", "escalation_json", "TEXT");
    ensureColumn(db, "context_access", "repomix_required", "INTEGER");
    ensureColumn(db, "context_access", "repomix_decision_json", "TEXT");

    db.pragma(`user_version = ${SCHEMA_VERSION}`);
}

function createHistoryStore(options = {}) {
    const repoPath = path.resolve(options.repoPath || ".");
    const dbPath = options.dbPath
        ? path.resolve(options.dbPath)
        : resolveHistoryDbPath(repoPath);
    const retentionDays = normalizeRetentionDays(options.retentionDays);
    const enabled = isHistoryFeatureEnabled(options);
    const sessionId = options.sessionId || buildSessionId(repoPath);

    let db = null;

    function ensureReady() {
        if (!db) {
            throw new Error("History store is not initialized. Call init() first.");
        }
    }

    function init() {
        if (!enabled) {
            return {
                enabled: false,
                reason: "feature-disabled",
                dbPath,
                retentionDays,
                sessionId,
            };
        }

        const Database = getSqliteDriver(options);
        if (!Database) {
            return {
                enabled: false,
                reason: "missing-better-sqlite3",
                dbPath,
                retentionDays,
                sessionId,
            };
        }

        fs.ensureDirSync(path.dirname(dbPath));
        db = new Database(dbPath, { timeout: 5000 });
        db.pragma("journal_mode = WAL");
        db.pragma("synchronous = NORMAL");
        initSchema(db);
        pruneExpired();

        return {
            enabled: true,
            dbPath,
            retentionDays,
            sessionId,
            schemaVersion: SCHEMA_VERSION,
        };
    }

    function startSession(metadata = {}) {
        ensureReady();

        const stmt = db.prepare(`
            INSERT INTO sessions (session_id, repo_path, branch, status)
            VALUES (?, ?, ?, 'active')
            ON CONFLICT(session_id) DO UPDATE SET
                repo_path = excluded.repo_path,
                branch = excluded.branch,
                status = 'active',
                updated_at = datetime('now')
        `);

        stmt.run(
            sessionId,
            repoPath,
            metadata.branch || null,
        );
    }

    function logTask(task) {
        ensureReady();
        if (!task?.taskText) return;

        const stmt = db.prepare(`
            INSERT INTO task_history (
                session_id,
                task_text,
                mode,
                selected_tier,
                suggested_skill_id,
                intent_summary,
                execution_ms,
                status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);

        stmt.run(
            sessionId,
            task.taskText,
            task.mode || null,
            task.selectedTier || null,
            task.suggestedSkillId || null,
            task.intentSummary || null,
            Number.isFinite(task.executionMs) ? Math.floor(task.executionMs) : null,
            task.status || "recorded",
        );
    }

    function logDecision(entry) {
        ensureReady();
        if (!entry?.decisionType) return;

        const resultJsonString = typeof entry.resultJson === "string" ? entry.resultJson : JSON.stringify(entry.resultJson);
        const resultJson = entry.resultJson == null
            ? null
            : (resultJsonString);

        const insertDecision = db.prepare(`
            INSERT INTO decision_log (
                session_id,
                decision_type,
                query_text,
                rationale,
                result_json
            ) VALUES (?, ?, ?, ?, ?)
        `);

        const insertDecisionFts = db.prepare(`
            INSERT INTO decision_log_fts (
                session_id,
                decision_type,
                query_text,
                rationale,
                result_json,
                created_at
            ) VALUES (?, ?, ?, ?, ?, datetime('now'))
        `);

        const tx = db.transaction(() => {
            insertDecision.run(
                sessionId,
                entry.decisionType,
                entry.queryText || null,
                entry.rationale || null,
                resultJson,
            );

            insertDecisionFts.run(
                sessionId,
                entry.decisionType,
                entry.queryText || null,
                entry.rationale || null,
                resultJson,
            );
        });

        tx();
    }

    function logContextAccess(entry) {
        ensureReady();
        if (!entry) return;

        const stmt = db.prepare(`
            INSERT INTO context_access (
                session_id,
                artifact_key,
                artifact_path,
                bytes_accessed,
                estimated_tokens,
                truncated,
                requested_tier,
                model_profile,
                budget_tokens,
                usable_input_tokens,
                selected_context_plan,
                strategy_reason,
                excluded_artifacts_json,
                downgrade_json,
                escalation_json,
                repomix_required,
                repomix_decision_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        stmt.run(
            sessionId,
            entry.artifactKey || null,
            entry.artifactPath || null,
            Number.isFinite(entry.bytesAccessed) ? Math.floor(entry.bytesAccessed) : null,
            Number.isFinite(entry.estimatedTokens) ? Math.floor(entry.estimatedTokens) : null,
            toBoolean(entry.truncated) ? 1 : 0,
            entry.requestedTier || null,
            entry.modelProfile || null,
            Number.isFinite(entry.budgetTokens) ? Math.floor(entry.budgetTokens) : null,
            Number.isFinite(entry.usableInputTokens) ? Math.floor(entry.usableInputTokens) : null,
            entry.selectedContextPlan || null,
            entry.strategyReason || null,
            entry.excludedArtifactsJson || null,
            entry.downgradeJson || null,
            entry.escalationJson || null,
            toBoolean(entry.repomixRequired) ? 1 : 0,
            entry.repomixDecisionJson || null,
        );
    }

    function recordArtifactVersion(entry) {
        ensureReady();
        if (!entry?.commit || !entry.artifactKey) return;

        const stmt = db.prepare(`
            INSERT INTO artifact_versions (
                repo_path,
                "commit",
                branch,
                artifact_key,
                artifact_path,
                artifact_hash,
                artifact_size_bytes
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `);

        stmt.run(
            repoPath,
            entry.commit,
            entry.branch || null,
            entry.artifactKey,
            entry.artifactPath || null,
            entry.artifactHash || null,
            Number.isFinite(entry.artifactSizeBytes) ? Math.floor(entry.artifactSizeBytes) : null,
        );
    }

    function searchSessionContext(query, options = {}) {
        ensureReady();
        if (!query || !String(query).trim()) return [];

        const limit = Math.min(
            MAX_QUERY_LIMIT,
            Math.max(1, Number.isFinite(options.limit) ? Math.floor(options.limit) : DEFAULT_QUERY_LIMIT),
        );
        const scopedSessionId = options.sessionId || sessionId;

        const stmt = db.prepare(`
            SELECT
                session_id,
                decision_type,
                query_text,
                rationale,
                result_json,
                created_at,
                bm25(decision_log_fts, 3.0, 2.0, 1.0, 0.5) AS rank
            FROM decision_log_fts
            WHERE decision_log_fts MATCH ?
              AND session_id = ?
            ORDER BY rank ASC
            LIMIT ?
        `);

        return stmt.all(String(query), scopedSessionId, limit);
    }

    function listRecentTasks(limit = 20) {
        ensureReady();

        const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
        const stmt = db.prepare(`
            SELECT
                task_text,
                mode,
                selected_tier,
                suggested_skill_id,
                status,
                created_at
            FROM task_history
            WHERE session_id = ?
            ORDER BY id DESC
            LIMIT ?
        `);

        return stmt.all(sessionId, safeLimit);
    }

    function pruneExpired() {
        ensureReady();

        const ageArg = `-${retentionDays} days`;
        const deleteExpiredTasks = db.prepare("DELETE FROM task_history WHERE created_at < datetime('now', ?)");
        const deleteExpiredDecisions = db.prepare("DELETE FROM decision_log WHERE created_at < datetime('now', ?)");
        const deleteExpiredDecisionsFts = db.prepare("DELETE FROM decision_log_fts WHERE created_at < datetime('now', ?)");
        const deleteExpiredAccess = db.prepare("DELETE FROM context_access WHERE created_at < datetime('now', ?)");
        const deleteExpiredArtifacts = db.prepare("DELETE FROM artifact_versions WHERE generated_at < datetime('now', ?)");
        const markInactiveSessions = db.prepare(`
            UPDATE sessions
            SET status = 'expired',
                updated_at = datetime('now')
            WHERE updated_at < datetime('now', ?)
              AND status = 'active'
        `);

        const tx = db.transaction(() => {
            const taskResult = deleteExpiredTasks.run(ageArg);
            const decisionResult = deleteExpiredDecisions.run(ageArg);
            deleteExpiredDecisionsFts.run(ageArg);
            const accessResult = deleteExpiredAccess.run(ageArg);
            const artifactResult = deleteExpiredArtifacts.run(ageArg);
            markInactiveSessions.run(ageArg);

            return {
                tasksDeleted: taskResult.changes,
                decisionsDeleted: decisionResult.changes,
                accessRowsDeleted: accessResult.changes,
                artifactVersionsDeleted: artifactResult.changes,
            };
        });

        return tx();
    }

    function stopSession() {
        if (!db) return;

        const stmt = db.prepare(`
            UPDATE sessions
            SET status = 'closed',
                updated_at = datetime('now')
            WHERE session_id = ?
        `);
        stmt.run(sessionId);
    }

    function setSessionStatus(status) {
        ensureReady();

        const stmt = db.prepare(`
            UPDATE sessions
            SET status = ?,
                updated_at = datetime('now')
            WHERE session_id = ?
        `);
        stmt.run(status, sessionId);
    }

    function close(options = {}) {
        if (!db) return;
        const stopSessionOnClose = options.stopSession !== false;
        try {
            if (stopSessionOnClose) {
                stopSession();
            }
        } finally {
            db.close();
            db = null;
        }
    }

    function getStatus() {
        return {
            enabled,
            repoPath,
            dbPath,
            retentionDays,
            sessionId,
            initialized: Boolean(db),
            schemaVersion: SCHEMA_VERSION,
        };
    }

    return {
        close,
        getStatus,
        init,
        listRecentTasks,
        logContextAccess,
        logDecision,
        logTask,
        pruneExpired,
        recordArtifactVersion,
        searchSessionContext,
        setSessionStatus,
        startSession,
        stopSession,
    };
}

export {
    DEFAULT_RETENTION_DAYS,
    SCHEMA_VERSION,
    createHistoryStore,
    isHistoryFeatureEnabled,
    resolveHistoryDbPath,
};
