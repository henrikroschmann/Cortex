import fsExtra from "fs-extra";
const { statSync, ensureDirSync, writeJsonSync, readJsonSync, existsSync, writeFileSync } = fsExtra;
import { resolve, join, dirname } from "path";
import { spawnSync } from "child_process";
import { getWorktreeStatus } from "../../core/repo-state.js";
import { publishJson } from "../../core/analysis-snapshot.js";
import { finalizeManifestAccounting } from "../../core/context/manifest-accounting.js";
import { buildTierBudget } from "../../core/context/budget-profile.js";
import { buildRepoMap } from "../../core/context/repo-map.js";
import {
    buildContextBudgetReportMarkdown,
    buildTokenHotspots,
    buildTokenLedger,
} from "../../core/context/reporting.js";
import { estimateTokensFromBytes, getTokenEstimatorMetadata } from "../../core/context/token-estimator.js";

function getArg(name) {
    const idx = process.argv.indexOf(name);
    return idx >= 0 ? process.argv[idx + 1] : null;
}

function estimateArtifact(filePath) {
    try {
        const bytes = statSync(filePath).size;
        return { sizeBytes: bytes, estimatedTokens: estimateTokensFromBytes(bytes) };
    } catch {
        return { sizeBytes: 0, estimatedTokens: 0 };
    }
}

function readJsonIfExists(filePath, fallback) {
    try {
        return existsSync(filePath) ? readJsonSync(filePath) : fallback;
    } catch {
        return fallback;
    }
}

function classifyArtifact(key) {
    const map = {
        manifest: { category: "metadata", flags: ["core"] },
        architecture: { category: "documentation", flags: ["summary"] },
        facts: { category: "facts", flags: ["structured"] },
        entrypoints: { category: "entrypoints", flags: ["structured"] },
        relations: { category: "relations", flags: ["structured"] },
        semanticIndex: { category: "semantic-index", flags: ["structured"] },
        mergedAst: { category: "signatures", flags: ["structured"] },
        csharpAst: { category: "signatures", flags: ["structured"] },
        tsAst: { category: "signatures", flags: ["structured"] },
        pythonAst: { category: "signatures", flags: ["structured"] },
        cppAst: { category: "signatures", flags: ["structured"] },
        graphNodes: { category: "graph", flags: ["structured"] },
        graphEdges: { category: "graph", flags: ["structured"] },
        graphIndexes: { category: "graph", flags: ["structured"] },
        graphFacts: { category: "graph", flags: ["structured"] },
        graphManifest: { category: "graph", flags: ["structured"] },
        repomixCompressed: { category: "repomix", flags: ["compressed-pack", "generated"] },
        repomixFull: { category: "repomix", flags: ["full-pack", "generated", "expensive"] },
        repoMap: { category: "repo-map", flags: ["budget-friendly", "structured"] },
        repoMapCompact: { category: "repo-map", flags: ["budget-friendly", "summary"] },
        repoSymbolsRanked: { category: "repo-map", flags: ["budget-friendly", "structured"] },
        repoSymbolEdges: { category: "repo-map", flags: ["structured"] },
        tokenLedger: { category: "telemetry", flags: ["generated", "structured"] },
        tokenHotspots: { category: "telemetry", flags: ["generated", "structured"] },
        contextBudgetReport: { category: "telemetry", flags: ["generated", "summary"] },
    };
    return map[key] || { category: "unknown", flags: [] };
}

function buildArtifactMetadata(artifactPaths) {
    const artifacts = {};
    for (const [key, filePath] of Object.entries(artifactPaths)) {
        if (process.argv.includes("--skip-repomix") && (key === "repomixFull" || key === "repomixCompressed")) continue;
        artifacts[key] = {
            path: filePath.replaceAll("\\", "/"),
            ...estimateArtifact(filePath),
            ...classifyArtifact(key),
        };
    }
    return artifacts;
}

function buildContextTiers(artifacts) {
    const contextTiers = {
        "tier-1-orient":    ["manifest", "architecture", "entrypoints"],
        "tier-2-navigate":  ["manifest", "architecture", "entrypoints", "repoMapCompact", "repoMap", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "facts", "relations", "semanticIndex"],
        "tier-3-implement": ["manifest", "architecture", "entrypoints", "repoMapCompact", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations", "mergedAst", "semanticIndex", "facts"],
        "tier-4-review":    ["manifest", "architecture", "entrypoints", "repoMapCompact", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations", "mergedAst", "semanticIndex", "facts", "repomixCompressed"],
        "tier-5-full":      ["manifest", "architecture", "entrypoints", "repoMapCompact", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations", "mergedAst", "semanticIndex", "facts", "repomixCompressed", "repomixFull"],
    };

    function tierTokenTotal(tierKeys) {
        return tierKeys.reduce((sum, key) => sum + (artifacts[key]?.estimatedTokens ?? 0), 0);
    }

    function tierSizeTotal(tierKeys) {
        return tierKeys.reduce((sum, key) => sum + (artifacts[key]?.sizeBytes ?? 0), 0);
    }

    return Object.fromEntries(
        Object.entries(contextTiers).map(([tier, allKeys]) => [tier, allKeys.filter(key => Object.hasOwn(artifacts, key))]).map(([tier, keys]) => [
            tier,
            { artifacts: keys, estimatedTokens: tierTokenTotal(keys), sizeBytes: tierSizeTotal(keys) }
        ])
    );
}

function buildManifest({ repo, commit, branch, artifacts, repoMapSummary }) {
    const contextTiers = buildContextTiers(artifacts);
    const manifest = {
        commit,
        branch,
        generationId: getArg("--generation-id"),
        worktreeStatus: getArg("--source-commit") === commit && getArg("--source-status") === "clean" && getWorktreeStatus(repo) === "clean" ? "clean" : "unverified",
        generatedAtUtc: new Date().toISOString(),
        tokenEstimator: getTokenEstimatorMetadata(),
        artifacts,
        contextTiers,
        repoTokenTotals: {
            allArtifacts: Object.values(artifacts).reduce((sum, artifact) => sum + (artifact.estimatedTokens ?? 0), 0),
            tier5Full: contextTiers["tier-5-full"]?.estimatedTokens ?? 0,
            tier4Review: contextTiers["tier-4-review"]?.estimatedTokens ?? 0,
        },
        tierTokenTotals: Object.fromEntries(
            Object.entries(contextTiers).map(([tier, value]) => [tier, value.estimatedTokens])
        ),
        repoMapArtifacts: {
            repoMap: artifacts.repoMap?.path || null,
            repoMapCompact: artifacts.repoMapCompact?.path || null,
            repoSymbolsRanked: artifacts.repoSymbolsRanked?.path || null,
            repoSymbolEdges: artifacts.repoSymbolEdges?.path || null,
        },
        tokenArtifacts: {
            tokenLedger: artifacts.tokenLedger?.path || null,
            tokenHotspots: artifacts.tokenHotspots?.path || null,
            contextBudgetReport: artifacts.contextBudgetReport?.path || null,
        },
        repoMapSummary,
        repoPath: repo,
    };

    for (const tier of Object.keys(manifest.contextTiers)) {
        manifest.contextTiers[tier].budget = buildTierBudget(manifest, tier);
    }

    return manifest;
}

const repo = resolve(getArg("--repo"));
const outDir = resolve(getArg("--outDir"));
const out = resolve(getArg("--out"));

let commit = "unknown";
let branch = "unknown";
try {
    const commitResult = spawnSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" });
    const branchResult = spawnSync("git", ["-C", repo, "rev-parse", "--abbrev-ref", "HEAD"], { encoding: "utf8" });
    if (commitResult.status === 0) commit = commitResult.stdout.trim();
    if (branchResult.status === 0) branch = branchResult.stdout.trim();
} catch { }

const artifactPaths = {
    manifest:            join(outDir, "manifest.json"),
    architecture:        join(outDir, "repo_architecture.md"),
    facts:               join(outDir, "repo_facts.json"),
    entrypoints:         join(outDir, "repo_entrypoints.json"),
    relations:           join(outDir, "repo_relations.json"),
    semanticIndex:       join(outDir, "repo_index.json"),
    mergedAst:           join(outDir, "repo_signatures_all.json"),
    csharpAst:           join(outDir, "repo_signatures_csharp.json"),
    tsAst:               join(outDir, "repo_signatures_ts.json"),
    pythonAst:           join(outDir, "repo_signatures_python.json"),
    cppAst:              join(outDir, "repo_signatures_cpp.json"),
    graphNodes:          join(outDir, "graph", "nodes.json"),
    graphEdges:          join(outDir, "graph", "edges.json"),
    graphIndexes:        join(outDir, "graph", "indexes.json"),
    graphFacts:          join(outDir, "graph", "facts.json"),
    graphManifest:       join(outDir, "graph", "manifest.json"),
    repomixCompressed:   join(outDir, "repo-compressed.xml"),
    repomixFull:         join(outDir, "repo-full.xml"),
    repoMap:             join(outDir, "repo_map.json"),
    repoMapCompact:      join(outDir, "repo_map.compact.md"),
    repoSymbolsRanked:   join(outDir, "repo_symbols_ranked.json"),
    repoSymbolEdges:     join(outDir, "repo_symbol_edges.json"),
    tokenLedger:         join(outDir, "token-ledger.json"),
    tokenHotspots:       join(outDir, "token-hotspots.json"),
    contextBudgetReport: join(outDir, "context-budget-report.md"),
};

const signatures = readJsonIfExists(artifactPaths.mergedAst, {});
const facts = readJsonIfExists(artifactPaths.facts, { facts: [], byFile: {} });
const relations = readJsonIfExists(artifactPaths.relations, { relations: [] });
const entrypoints = readJsonIfExists(artifactPaths.entrypoints, { entrypoints: [] });
const semanticIndex = readJsonIfExists(artifactPaths.semanticIndex, {});

const repoMap = buildRepoMap({
    repoPath: repo,
    signatures,
    facts,
    relations,
    entrypoints,
    semanticIndex,
});

ensureDirSync(dirname(artifactPaths.repoMap));
writeJsonSync(artifactPaths.repoMap, repoMap.repoMap, { spaces: 2 });
writeJsonSync(artifactPaths.repoSymbolsRanked, repoMap.repoSymbolsRanked, { spaces: 2 });
writeJsonSync(artifactPaths.repoSymbolEdges, repoMap.repoSymbolEdges, { spaces: 2 });
writeFileSync(artifactPaths.repoMapCompact, repoMap.repoMapCompactMarkdown);

let artifacts = buildArtifactMetadata(artifactPaths);
let manifest = buildManifest({
    repo,
    commit,
    branch,
    artifacts,
    repoMapSummary: {
        topFiles: (repoMap.repoMap.files || []).slice(0, 10).map(item => ({
            path: item.path,
            score: item.score,
        })),
        topSymbols: (repoMap.repoSymbolsRanked.symbols || []).slice(0, 10).map(item => ({
            file: item.file,
            name: item.name,
            score: item.score,
        })),
    },
});

const tokenLedger = buildTokenLedger(manifest);
const tokenHotspots = {
    generatedAtUtc: new Date().toISOString(),
    hotspots: buildTokenHotspots(manifest),
};
const contextBudgetReport = buildContextBudgetReportMarkdown(manifest);

writeJsonSync(artifactPaths.tokenLedger, tokenLedger, { spaces: 2 });
writeJsonSync(artifactPaths.tokenHotspots, tokenHotspots, { spaces: 2 });
writeFileSync(artifactPaths.contextBudgetReport, contextBudgetReport);

artifacts = buildArtifactMetadata(artifactPaths);
manifest = buildManifest({
    repo,
    commit,
    branch,
    artifacts,
    repoMapSummary: {
        topFiles: (repoMap.repoMap.files || []).slice(0, 10).map(item => ({
            path: item.path,
            score: item.score,
        })),
        topSymbols: (repoMap.repoSymbolsRanked.symbols || []).slice(0, 10).map(item => ({
            file: item.file,
            name: item.name,
            score: item.score,
        })),
    },
});

ensureDirSync(dirname(out));
publishJson(out, finalizeManifestAccounting(manifest));
