#!/usr/bin/env node
/**
 * context-select: Given a task description, recommends the minimum-viable
 * context tier from manifest.json and prints the artifact paths to load.
 *
 * Usage:
 *   node tools/context-select/index.js --manifest .cortex/manifest.json --task "scaffold new NATS consumer"
 *
 * Outputs JSON: { tier, estimatedTokens, sizeBytes, budget, artifacts: [path, ...] }
 */

import fsExtra from "fs-extra";
const { existsSync, readJsonSync } = fsExtra;
import { resolve } from "path";
import { getTierArtifacts, selectTier } from "../../core/task-routing.js";

function getArg(name) {
    const idx = process.argv.indexOf(name);
    return idx >= 0 ? process.argv[idx + 1] : null;
}

  const manifestPath = resolve(getArg("--manifest") || ".cortex/manifest.json");
const task = (getArg("--task") || "").toLowerCase();

if (!existsSync(manifestPath)) {
    process.stderr.write(`manifest not found: ${manifestPath}\n`);
    process.exit(1);
}

const manifest = readJsonSync(manifestPath);
const tierName = getArg("--tier") || selectTier(task);
const budgetTokens = getArg("--budget");
const modelProfile = getArg("--profile") || "local-32k";
const { tierData: tier, budget, selectedContextPlan } = getTierArtifacts(manifest, tierName, {
    task,
    modelProfile,
    budgetTokens: budgetTokens ? Number.parseInt(budgetTokens, 10) : undefined,
});

if (!tier) {
    process.stderr.write(`unknown tier: ${tierName}\nAvailable: ${Object.keys(manifest.contextTiers || {}).join(", ")}\n`);
    process.exit(1);
}

const result = {
    tier: tierName,
    estimatedTokens: tier.estimatedTokens,
    sizeBytes: tier.sizeBytes ?? 0,
    budget,
    selectedContextPlan,
    artifacts: tier.artifacts.map(key => ({
        key,
        path: manifest.artifacts[key]?.path,
        estimatedTokens: manifest.artifacts[key]?.estimatedTokens ?? 0,
        sizeBytes: manifest.artifacts[key]?.sizeBytes ?? 0,
    })).filter(artifact => artifact.path),
};

process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
