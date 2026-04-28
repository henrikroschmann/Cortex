import fsExtra from "fs-extra";
const { existsSync, readJsonSync, ensureDirSync, writeJsonSync } = fsExtra;
import { resolve, dirname } from "path";

function getArg(name) {
    const idx = process.argv.indexOf(name);
    return idx >= 0 ? process.argv[idx + 1] : null;
}

const factsPath = resolve(getArg("--facts"));
const out = resolve(getArg("--out"));

const facts = existsSync(factsPath) ? readJsonSync(factsPath) : { facts: [] };
const entryKinds = new Set(["entrypoint", "http-bootstrap", "route-handler", "page"]);
const entrypoints = (facts.facts || [])
    .filter(fact => entryKinds.has(fact.kind))
    .map(fact => ({
        file: fact.file,
        kind: fact.kind,
        name: fact.name,
        confidence: fact.confidence,
        provenance: fact.provenance,
    }));

ensureDirSync(dirname(out));
writeJsonSync(out, {
    generatedAtUtc: new Date().toISOString(),
    entrypoints,
}, { spaces: 2 });
