import fsExtra from "fs-extra";
const { statSync, ensureDirSync, writeJsonSync } = fsExtra;
import { resolve, join, dirname } from "path";
import { spawnSync } from "child_process";
import { buildTierBudget } from "../../core/context/budget-profile.js";

function getArg(name) {
    const idx = process.argv.indexOf(name);
    return idx >= 0 ? process.argv[idx + 1] : null;
}

// Rough token estimate: 1 token ≈ 4 bytes for code/JSON/XML
function estimateTokens(filePath) {
    try {
        const bytes = statSync(filePath).size;
        return { sizeBytes: bytes, estimatedTokens: Math.ceil(bytes / 4) };
    } catch {
        return { sizeBytes: 0, estimatedTokens: 0 };
    }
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
    manifest:          join(outDir, "manifest.json"),
    architecture:      join(outDir, "repo_architecture.md"),
    facts:             join(outDir, "repo_facts.json"),
    entrypoints:       join(outDir, "repo_entrypoints.json"),
    relations:         join(outDir, "repo_relations.json"),
    semanticIndex:     join(outDir, "repo_index.json"),
    mergedAst:         join(outDir, "repo_signatures_all.json"),
    csharpAst:         join(outDir, "repo_signatures_csharp.json"),
    tsAst:             join(outDir, "repo_signatures_ts.json"),
    graphNodes:        join(outDir, "graph", "nodes.json"),
    graphEdges:        join(outDir, "graph", "edges.json"),
    graphIndexes:      join(outDir, "graph", "indexes.json"),
    graphFacts:        join(outDir, "graph", "facts.json"),
    graphManifest:     join(outDir, "graph", "manifest.json"),
    repomixCompressed: join(outDir, "repo-compressed.xml"),
    repomixFull:       join(outDir, "repo-full.xml"),
};

// Context tiers define the minimum-cost artifact set for each agent mode
const contextTiers = {
    "tier-1-orient":    ["manifest", "architecture", "entrypoints"],
    "tier-2-navigate":  ["manifest", "architecture", "entrypoints", "facts", "semanticIndex"],
    "tier-3-implement": ["manifest", "architecture", "entrypoints", "facts", "semanticIndex", "relations", "mergedAst"],
    "tier-4-review":    ["manifest", "architecture", "entrypoints", "facts", "semanticIndex", "relations", "mergedAst", "repomixCompressed"],
    "tier-5-full":      ["manifest", "architecture", "entrypoints", "facts", "semanticIndex", "relations", "mergedAst", "repomixCompressed", "repomixFull"],
};

const artifacts = {};
for (const [key, filePath] of Object.entries(artifactPaths)) {
    artifacts[key] = { path: filePath.replaceAll("\\", "/"), ...estimateTokens(filePath) };
}

function tierTokenTotal(tierKeys) {
    return tierKeys.reduce((sum, k) => sum + (artifacts[k]?.estimatedTokens ?? 0), 0);
}

function tierSizeTotal(tierKeys) {
    return tierKeys.reduce((sum, k) => sum + (artifacts[k]?.sizeBytes ?? 0), 0);
}

const manifest = {
    commit,
    branch,
    generatedAtUtc: new Date().toISOString(),
    artifacts,
    contextTiers: Object.fromEntries(
        Object.entries(contextTiers).map(([tier, keys]) => [
            tier,
            { artifacts: keys, estimatedTokens: tierTokenTotal(keys), sizeBytes: tierSizeTotal(keys) }
        ])
    ),
};

for (const tier of Object.keys(manifest.contextTiers)) {
    manifest.contextTiers[tier].budget = buildTierBudget(manifest, tier);
}

ensureDirSync(dirname(out));
writeJsonSync(out, manifest, { spaces: 2 });
