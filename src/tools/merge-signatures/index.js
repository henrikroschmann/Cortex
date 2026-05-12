import fsExtra from "fs-extra";
const { existsSync, readJsonSync, ensureDirSync, writeJsonSync } = fsExtra;
import { resolve, dirname } from "path";

function getArg(name) {
    const idx = process.argv.indexOf(name);
    return idx >= 0 ? process.argv[idx + 1] : null;
}

const csharpPath = resolve(getArg("--csharp"));
const tsPath = resolve(getArg("--ts"));
const pythonPath = resolve(getArg("--python"));
const cppPath = resolve(getArg("--cpp"));
const out = resolve(getArg("--out"));

const csharp = existsSync(csharpPath) ? readJsonSync(csharpPath) : {};
const ts = existsSync(tsPath) ? readJsonSync(tsPath) : {};
const python = existsSync(pythonPath) ? readJsonSync(pythonPath) : {};
const cpp = existsSync(cppPath) ? readJsonSync(cppPath) : {};

const merged = {
    generatedAtUtc: new Date().toISOString(),
    csharp,
    typescript: ts,
    python,
    cpp,
};

ensureDirSync(dirname(out));
writeJsonSync(out, merged);