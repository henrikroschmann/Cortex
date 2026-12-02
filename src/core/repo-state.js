"use strict";

import fsExtra from "fs-extra";
const { existsSync } = fsExtra;
import { join, resolve, dirname } from "path";
import { fileURLToPath } from "url";
const __dirname = dirname(fileURLToPath(import.meta.url));
import { spawnSync } from "child_process";
import { readPublishedManifest } from "./analysis-snapshot.js";
import { captureAnalysisSubject, sameAnalysisSubject } from "./analysis-subject.js";
import { analyzerIdentity, sameAnalyzerIdentity } from "./analyzer-identity.js";

const CLI_PATH = join(__dirname, "..", "..", "cli", "index.js");

function getCurrentCommit(repoPath) {
    const result = spawnSync("git", ["-C", repoPath, "rev-parse", "HEAD"], { encoding: "utf8" });
    return result.status === 0 ? result.stdout.trim() : null;
}

// Generated Cortex artifacts do not represent source edits. Other visible
// tracked and untracked changes invalidate a HEAD-only analysis cache.
function getWorktreeStatus(repoPath) {
    const result = spawnSync("git", ["-C", repoPath, "status", "--porcelain", "--untracked-files=normal", "--", ".", ":(exclude).cortex"], { encoding: "utf8", timeout: 5000 });
    if (result.status !== 0 || result.error) return "unknown";
    return result.stdout.trim() ? "dirty" : "clean";
}

function isManifestFresh(manifestPath, repoPath, options = {}) {
    if (!existsSync(manifestPath)) return false;

    try {
        const manifest = readPublishedManifest(manifestPath);
        if(manifest.generationId&&!sameAnalyzerIdentity(manifest.analyzer,analyzerIdentity()))return false;
        const readCurrentCommit = options.getCurrentCommit || getCurrentCommit;
        const head = readCurrentCommit(repoPath);

        if (!head) return true;
        if (!manifest.commit || manifest.commit === "unknown") return false;
        if (manifest.commit !== head) return false;
        // A custom commit reader may represent a synthetic repository in tests.
        const readStatus = options.getWorktreeStatus || (options.getCurrentCommit ? null : getWorktreeStatus);
        if (manifest.sourceSubject) {
            return sameAnalysisSubject(manifest.sourceSubject, captureAnalysisSubject(repoPath));
        }
        return readStatus ? manifest.worktreeStatus === "clean" && readStatus(repoPath) === "clean" : true;
    } catch {
        return false;
    }
}

function defaultRunAnalysis(repoPath, brainDir) {
    const result = spawnSync(
        process.execPath,
        [CLI_PATH, "analyze", repoPath, "--out", brainDir, "--no-install", "--skip-repomix"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );

    return {
        success: result.status === 0,
        output: [result.stdout, result.stderr].filter(Boolean).join("\n").slice(0, 5000),
    };
}

async function ensureAnalyzedRepo(repoPath, options = {}) {
    const resolvedRepo = resolve(repoPath);
    const brainDir = join(resolvedRepo, ".cortex");
    const manifestPath = join(brainDir, "manifest.json");
    const fresh = isManifestFresh(manifestPath, resolvedRepo, options);

    let analyzed = false;
    let analyzeResult = null;

    if (!fresh) {
        const runAnalysis = options.runAnalysis || defaultRunAnalysis;
        analyzeResult = await Promise.resolve(runAnalysis(resolvedRepo, brainDir));
        analyzed = true;

        if (!analyzeResult?.success) {
            throw new Error(`Analysis failed:\n${analyzeResult?.output || "unknown error"}`);
        }
    }

    if (!existsSync(manifestPath)) {
        throw new Error(`No .cortex/manifest.json found at ${brainDir}. Run analyze first.`);
    }

    const manifest = readPublishedManifest(manifestPath);

    return {
        repoPath: resolvedRepo,
        brainDir,
        manifestPath,
        manifest,
        fresh,
        analyzed,
        analyzeResult,
    };
}

export {
    defaultRunAnalysis,
    ensureAnalyzedRepo,
    getCurrentCommit,
    getWorktreeStatus,
    isManifestFresh,
};

export default {
    defaultRunAnalysis,
    ensureAnalyzedRepo,
    getCurrentCommit,
    getWorktreeStatus,
    isManifestFresh,
};
