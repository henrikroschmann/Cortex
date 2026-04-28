"use strict";

/**
 * session-events.js
 * Append-only event log for sessions (events.json).
 * Only changes when event schema or query patterns change.
 */

import fsExtra from "fs-extra";
const { existsSync, readJsonSync, writeJsonSync } = fsExtra;
import { join } from "path";
import { randomUUID } from "crypto";

const EVENTS_FILE = "events.json";

function getEventFile(sessionDir) {
    return join(sessionDir, EVENTS_FILE);
}

/**
 * Read all events for a session. Returns an empty array if none exist yet.
 * @param {string} sessionDir
 * @returns {object[]}
 */
function readSessionEvents(sessionDir) {
    const eventsPath = getEventFile(sessionDir);
    return existsSync(eventsPath) ? readJsonSync(eventsPath) : [];
}

/**
 * Append a single event to the session event log.
 * @param {string} sessionDir
 * @param {string} type       Event type identifier.
 * @param {object} [payload]  Arbitrary structured payload.
 * @returns {object} The appended event entry.
 */
function appendEvent(sessionDir, type, payload = {}) {
    const events = readSessionEvents(sessionDir);
    const entry  = {
        id:            randomUUID(),
        type,
        recordedAtUtc: new Date().toISOString(),
        payload,
    };
    events.push(entry);
    writeJsonSync(getEventFile(sessionDir), events, { spaces: 2 });
    return entry;
}

/**
 * Return all events matching a specific type.
 * @param {string} sessionDir
 * @param {string} type
 * @returns {object[]}
 */
function getEventsByType(sessionDir, type) {
    return readSessionEvents(sessionDir).filter(e => e.type === type);
}

/**
 * Return all events recorded at or after a given ISO timestamp.
 * @param {string} sessionDir
 * @param {string} sinceUtc  ISO 8601 timestamp.
 * @returns {object[]}
 */
function getEventsSinceTime(sessionDir, sinceUtc) {
    const cutoff = new Date(sinceUtc).getTime();
    return readSessionEvents(sessionDir).filter(
        e => new Date(e.recordedAtUtc).getTime() >= cutoff,
    );
}

export {
    appendEvent,
    getEventFile,
    getEventsByType,
    getEventsSinceTime,
    readSessionEvents,
};
