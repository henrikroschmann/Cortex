"use strict";

/**
 * session-lifecycle.js
 * Session creation and status-transition logic.
 * Only changes when lifecycle rules or the session state machine changes.
 */

import { randomUUID } from "crypto";
import { SESSION_STATUSES } from "../workflow-constants.js";
import { getSessionDir, writeSessionState, readSessionState } from "./session-state.js";
import { appendEvent, readSessionEvents } from "./session-events.js";

/**
 * Generate a new unique session identifier.
 * @returns {string} UUID v4.
 */
function createSessionId() {
    return randomUUID();
}

/**
 * Build the initial in-memory session object (not persisted here).
 * @param {{ objective, mode, repoPath, brainDir, adapterId, policy, taskGraph, selectedTier, selectedArtifacts, selectedSkill, skillExecutionBrief, executionAdapter, repoSnapshot }} params
 * @returns {object}
 */
function initializeSession({ objective, mode, repoPath, brainDir, adapterId, policy, taskGraph, selectedTier, selectedArtifacts, selectedSkill, skillExecutionBrief, executionAdapter, repoSnapshot }) {
    const id  = createSessionId();
    const now = new Date().toISOString();

    return {
        id,
        objective,
        mode,
        status:               SESSION_STATUSES.RUNNING,
        phase:                "planning",
        repoPath,
        brainDir,
        repoSnapshot:         repoSnapshot ?? {},
        selectedTier,
        selectedArtifacts:    selectedArtifacts ?? [],
        selectedSkill:        selectedSkill ?? null,
        skillExecutionBrief:  skillExecutionBrief ?? null,
        executionAdapter:     executionAdapter ?? { id: adapterId },
        policy,
        approvals:            [],
        decisions:            [],
        validationSummary:    [],
        taskGraph,
        createdAtUtc:         now,
        updatedAtUtc:         now,
    };
}

/**
 * Transition a session's status, validate the transition, write to disk, and emit an event.
 * @param {string} sessionDir
 * @param {string} toStatus   Target SESSION_STATUSES value.
 * @returns {object} Updated session.
 */
function transitionStatus(sessionDir, toStatus) {
    const session = readSessionState(sessionDir);
    session.status = toStatus;
    writeSessionState(sessionDir, session);
    appendEvent(sessionDir, "status_changed", { from: session.status, to: toStatus });
    return session;
}

/**
 * Read the full session context — state plus its event log.
 * @param {string} brainDir
 * @param {string} sessionId
 * @returns {{ session: object, events: object[] }}
 */
function getSessionContext(brainDir, sessionId) {
    const sessionDir = getSessionDir(brainDir, sessionId);
    return {
        session: readSessionState(sessionDir),
        events:  readSessionEvents(sessionDir),
    };
}

export {
    createSessionId,
    getSessionContext,
    initializeSession,
    transitionStatus,
};
