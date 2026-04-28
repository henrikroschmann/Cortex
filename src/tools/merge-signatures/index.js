import fsExtra from "fs-extra";
const { existsSync, readJsonSync, ensureDirSync, writeJsonSync } = fsExtra;
import { resolve, dirname } from "path";

function getArg(name) {
    const idx = process.argv.indexOf(name);
    return idx >= 0 ? process.argv[idx + 1] : null;
}

const csharpPath = resolve(getArg("--csharp"));
const tsPath = resolve(getArg("--ts"));
const out = resolve(getArg("--out"));

const csharp = existsSync(csharpPath) ? readJsonSync(csharpPath) : {};
const ts = existsSync(tsPath) ? readJsonSync(tsPath) : {};

const merged = {
    generatedAtUtc: new Date().toISOString(),
    csharp,
    typescript: ts
};

ensureDirSync(dirname(out));
writeJsonSync(out, merged, { spaces: 2 });