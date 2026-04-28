"use strict";

/**
 * session-state.js
 * Low-level persistence for session records (session.json).
 * Only changes when storage format or file layout changes.
 */

import fsExtra from "fs-extra";
const { ensureDirSync, existsSync, readJsonSync, writeJsonSync, readdirSync } = fsExtra;
import { join } from "path";

const SESSIONS_SUBDIR = "sessions";
const SESSION_FILE    = "session.json";

function getSessionsDir(brainDir) {
    return join(brainDir, SESSIONS_SUBDIR);
}

function getSessionDir(brainDir, sessionId) {
    return join(getSessionsDir(brainDir), sessionId);
}

function getSessionFile(sessionDir) {
    return join(sessionDir, SESSION_FILE);
}

/**
 * Write session state to disk, stamping updatedAtUtc.
 * @param {string} sessionDir
 * @param {object} state
 * @returns {object} The mutated state.
 */
function writeSessionState(sessionDir, state) {
    ensureDirSync(sessionDir);
    state.updatedAtUtc = new Date().toISOString();
    writeJsonSync(getSessionFile(sessionDir), state, { spaces: 2 });
    return state;
}

/**
 * Read session state from disk.
 * @param {string} sessionDir
 * @returns {object}
 */
function readSessionState(sessionDir) {
    return readJsonSync(getSessionFile(sessionDir));
}

/**
 * Return whether a session directory and its state file exist.
 * @param {string} sessionDir
 * @returns {boolean}
 */
function sessionExists(sessionDir) {
    return existsSync(getSessionFile(sessionDir));
}

/**
 * List all session ids for a given brain directory.
 * @param {string} brainDir
 * @returns {string[]}
 */
function listSessionIds(brainDir) {
    const sessionsDir = getSessionsDir(brainDir);
    if (!existsSync(sessionsDir)) return [];

    return readdirSync(sessionsDir, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && existsSync(join(sessionsDir, entry.name, SESSION_FILE)))
        .map(entry => entry.name);
}

/**
 * Enrich a session object with its resolved sessionDir path.
 * @param {object} session
 * @returns {object}
 */
function hydrateSessionPaths(session) {
    return {
        ...session,
        sessionDir: getSessionDir(session.brainDir, session.id),
    };
}

export {
    getSessionDir,
    getSessionsDir,
    getSessionFile,
    hydrateSessionPaths,
    listSessionIds,
    readSessionState,
    sessionExists,
    writeSessionState,
};
