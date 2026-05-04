import fsExtra from "fs-extra";
const { existsSync, readJsonSync, ensureDirSync, writeJsonSync } = fsExtra;
import { dirname, join, resolve, relative } from "path";

function getArg(name) {
    const idx = process.argv.indexOf(name);
    return idx >= 0 ? process.argv[idx + 1] : null;
}

function uniqueBy(items, keyFn) {
    const seen = new Set();
    return items.filter(item => {
        const key = keyFn(item);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

function resolveImport(repo, fromFile, source) {
    if (!source?.startsWith(".")) return source;

    const baseDir = dirname(join(repo, fromFile));
    const candidate = resolve(baseDir, source);
    const candidates = [
        candidate,
        `${candidate}.js`,
        `${candidate}.jsx`,
        `${candidate}.ts`,
        `${candidate}.tsx`,
        join(candidate, "index.js"),
        join(candidate, "index.jsx"),
        join(candidate, "index.ts"),
        join(candidate, "index.tsx"),
    ];

    const resolved = candidates.find(item => existsSync(item));
    if (!resolved) return source;

    return relative(repo, resolved).replaceAll('\\', "/");
}

const repo = resolve(getArg("--repo"));
const signaturesPath = resolve(getArg("--signatures"));
const factsPath = resolve(getArg("--facts"));
const out = resolve(getArg("--out"));

const signatures = existsSync(signaturesPath) ? readJsonSync(signaturesPath) : {};
const facts = existsSync(factsPath) ? readJsonSync(factsPath) : { byFile: {} };
const relations = [];

// Pre-index relations by (from, type) to avoid O(N²) scans inside the loop.
/** @type {Map<string, Array>} */
const relationsByFromInternal = new Map();
/** @type {Map<string, Array>} */
const relationsByFromExternal = new Map();

function indexRelation(relation) {
    if (relation.type === "imports-internal") {
        if (!relationsByFromInternal.has(relation.from)) relationsByFromInternal.set(relation.from, []);
        relationsByFromInternal.get(relation.from).push(relation);
    } else if (relation.type === "imports-external") {
        if (!relationsByFromExternal.has(relation.from)) relationsByFromExternal.set(relation.from, []);
        relationsByFromExternal.get(relation.from).push(relation);
    }
}

for (const [file, tsSig] of Object.entries(signatures.typescript || {})) {
    for (const entry of tsSig.imports || []) {
        const target = resolveImport(repo, file, entry.source);
        const relation = {
            from: file,
            to: target,
            type: entry.source.startsWith(".") ? "imports-internal" : "imports-external",
            confidence: entry.source.startsWith(".") ? 0.95 : 0.8,
            provenance: {
                file,
                symbol: entry.local || null,
                reason: `Import source "${entry.source}" detected in language extractor.`,
                detector: "import-graph",
                confidence: entry.source.startsWith(".") ? 0.95 : 0.8,
            },
        };
        relations.push(relation);
        indexRelation(relation);
    }

    const fileFacts = facts.byFile?.[file] || [];
    const hasService = fileFacts.some(fact => fact.kind === "service");
    const hasDataAccess = fileFacts.some(fact => fact.kind === "data-access");

    if (hasService) {
        for (const relation of relationsByFromInternal.get(file) || []) {
            const targetFacts = facts.byFile?.[relation.to] || [];
            if (targetFacts.some(fact => fact.kind === "data-access")) {
                relations.push({
                    from: file,
                    to: relation.to,
                    type: "depends-on-data-access",
                    confidence: 0.72,
                    provenance: {
                        file,
                        symbol: null,
                        reason: "Service file imports a file classified as data access.",
                        detector: "service-dependency",
                        confidence: 0.72,
                    },
                });
            }
        }
    }

    if (hasDataAccess) {
        for (const relation of relationsByFromExternal.get(file) || []) {
            relations.push({
                from: file,
                to: relation.to,
                type: "uses-external-package",
                confidence: 0.6,
                provenance: {
                    file,
                    symbol: null,
                    reason: "Data-access file imports an external package.",
                    detector: "external-package-usage",
                    confidence: 0.6,
                },
            });
        }
    }
}

ensureDirSync(dirname(out));
writeJsonSync(out, {
    generatedAtUtc: new Date().toISOString(),
    relations: uniqueBy(relations, relation => [relation.from, relation.to, relation.type].join("|")),
});
