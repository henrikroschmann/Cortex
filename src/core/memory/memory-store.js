"use strict";

/**
 * memory-store.js
 * Manages repo-level and session-level memory files under .cortex/.
 * Only changes when memory schema or persistence strategy changes.
 */

import fsExtra from "fs-extra";
const { existsSync, ensureDirSync, readJsonSync, writeJsonSync } = fsExtra;
import { join } from "path";

const REPO_MEMORY_FILE   = "repo_memory.json";
const SESSION_MEMORY_FILE = "session_memory.json";
const CASE_LIBRARY_DIR   = "case_library";

function getRepoMemoryPath(brainDir)   { return join(brainDir, REPO_MEMORY_FILE); }
function getSessionMemoryPath(sessionDir) { return join(sessionDir, SESSION_MEMORY_FILE); }

function ensureRepoMemory(brainDir) {
    const memPath = getRepoMemoryPath(brainDir);
    if (!existsSync(memPath)) {
        writeJsonSync(memPath, {
            createdAtUtc:       new Date().toISOString(),
            conventions:        [],
            validationRecipes:  [],
            commonPaths:        [],
            preferredCommands:  [],
            casesPromoted:      [],
        }, { spaces: 2 });
    }
    return memPath;
}

function ensureSessionMemory(sessionDir) {
    ensureDirSync(sessionDir);
    const memPath = getSessionMemoryPath(sessionDir);
    if (!existsSync(memPath)) {
        writeJsonSync(memPath, {
            discoveries: [],
            assumptions: [],
            blockers:    [],
            decisions:   [],
        }, { spaces: 2 });
    }
    return memPath;
}

function appendSessionMemory(sessionDir, key, value) {
    const memPath  = ensureSessionMemory(sessionDir);
    const memory   = readJsonSync(memPath);
    const list     = Array.isArray(memory[key]) ? memory[key] : [];
    list.push(value);
    memory[key] = list;
    writeJsonSync(memPath, memory, { spaces: 2 });
}

function listMemoryEntries({ brainDir, sessionDir }) {
    return [
        {
            id:      "repo_memory",
            path:    getRepoMemoryPath(brainDir),
            type:    "repo_memory",
            content: readJsonSync(ensureRepoMemory(brainDir)),
        },
        {
            id:      "session_memory",
            path:    getSessionMemoryPath(sessionDir),
            type:    "session_memory",
            content: readJsonSync(ensureSessionMemory(sessionDir)),
        },
    ];
}

function promoteCase(brainDir, session) {
    const casesDir = join(brainDir, CASE_LIBRARY_DIR);
    ensureDirSync(casesDir);
    writeJsonSync(join(casesDir, `${session.id}.json`), {
        sessionId:          session.id,
        objective:          session.objective,
        mode:               session.mode,
        completedAtUtc:     new Date().toISOString(),
        selectedTier:       session.selectedTier,
        selectedSkill:      session.selectedSkill,
        validationSummary:  session.validationSummary,
    }, { spaces: 2 });

    const repoMemPath = ensureRepoMemory(brainDir);
    const repoMem     = readJsonSync(repoMemPath);
    repoMem.casesPromoted.push({ sessionId: session.id, objective: session.objective });
    writeJsonSync(repoMemPath, repoMem, { spaces: 2 });
}

export {
    appendSessionMemory,
    ensureRepoMemory,
    ensureSessionMemory,
    listMemoryEntries,
    promoteCase,
};
