import fsExtra from "fs-extra";
const { existsSync, readJsonSync, ensureDirSync, writeFileSync } = fsExtra;
import { resolve, dirname } from "path";

function getArg(name) {
    const idx = process.argv.indexOf(name);
    return idx >= 0 ? process.argv[idx + 1] : null;
}

function bulletList(items, emptyText = "- none detected") {
    return items.length ? items.map(item => `- ${item}`).join("\n") : emptyText;
}

function topFacts(facts, kind, limit = 5) {
    return facts
        .filter(fact => fact.kind === kind)
        .sort((left, right) => right.confidence - left.confidence)
        .slice(0, limit);
}

const indexPath = resolve(getArg("--index"));
const sigPath = resolve(getArg("--signatures"));
const factsPath = resolve(getArg("--facts"));
const relationsPath = resolve(getArg("--relations"));
const entrypointsPath = resolve(getArg("--entrypoints"));
const out = resolve(getArg("--out"));

const index = existsSync(indexPath) ? readJsonSync(indexPath) : {};
const signatures = existsSync(sigPath) ? readJsonSync(sigPath) : {};
const facts = existsSync(factsPath) ? readJsonSync(factsPath) : { facts: [] };
const relations = existsSync(relationsPath) ? readJsonSync(relationsPath) : { relations: [] };
const entrypoints = existsSync(entrypointsPath) ? readJsonSync(entrypointsPath) : { entrypoints: [] };

const entryLines = entrypoints.entrypoints
    .slice(0, 6)
    .map(item => `${item.file} (${item.kind}, confidence ${item.confidence})`);
const flowLines = [
    ...topFacts(facts.facts || [], "http-bootstrap", 4).map(fact => `${fact.file} boots HTTP flow`),
    ...topFacts(facts.facts || [], "route-handler", 4).map(fact => `${fact.file} handles routes or middleware`),
    ...topFacts(facts.facts || [], "message-consumer", 4).map(fact => `${fact.file} consumes messages`),
    ...topFacts(facts.facts || [], "message-publisher", 4).map(fact => `${fact.file} publishes messages`),
];
const formatWithOptionalName = (file, name) => name ? `${file} (${name})` : file;
const persistenceLines = topFacts(facts.facts || [], "data-access", 6).map(fact => formatWithOptionalName(fact.file, fact.name));
const uiLines = [
    ...topFacts(facts.facts || [], "ui-component", 6).map(fact => formatWithOptionalName(fact.file, fact.name)),
    ...topFacts(facts.facts || [], "page", 4).map(fact => `${fact.file} (page)`),
];
const externalLines = relations.relations
    .filter(relation => relation.type === "imports-external" || relation.type === "uses-external-package")
    .slice(0, 6)
    .map(relation => `${relation.from} -> ${relation.to}`);

const lowConfidenceFacts = (facts.facts || []).filter(fact => fact.confidence < 0.7).slice(0, 4);
const md = `# System Overview

Initial architecture hypothesis generated from static analysis. Treat low-confidence items as leads until verified against source, tests, runtime traces, or team-owned architecture documents.

# Entry Points

${bulletList(entryLines)}

# Request / Message Flow

${bulletList([...new Set(flowLines)].slice(0, 6))}

# Persistence

${bulletList([...new Set(persistenceLines)].slice(0, 6))}

# UI

${bulletList([...new Set(uiLines)].slice(0, 6))}

# External Integrations

${bulletList([...new Set(externalLines)].slice(0, 6))}

# Signatures Summary

- C# files with extracted signatures: ${Object.keys(signatures.csharp || {}).length}
- JS/TS/React files with extracted signatures: ${Object.keys(signatures.typescript || {}).length}
- Python files with extracted signatures: ${Object.keys(signatures.python || {}).length}
- C++ files with extracted signatures: ${Object.keys(signatures.cpp || {}).length}
- Files with semantic tags: ${Object.keys(index).length}

# Confidence And Gaps

${bulletList(lowConfidenceFacts.map(fact => `${fact.file}: ${fact.kind} inferred via ${fact.provenance?.detector || "detector"} (${fact.confidence})`), "- no low-confidence facts recorded")}
- Relationship graph is lightweight and import-based; deep runtime flow is still inferred conservatively.
- External system detection only reports recognizable package or code patterns.
`;

ensureDirSync(dirname(out));
writeFileSync(out, md);
