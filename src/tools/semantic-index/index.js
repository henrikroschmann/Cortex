import fsExtra from "fs-extra";
const { existsSync, readJsonSync, ensureDirSync, writeJsonSync } = fsExtra;
import { resolve, basename, dirname } from "node:path";
import { sync } from "glob";

function getArg(name) {
    const idx = process.argv.indexOf(name);
    return idx >= 0 ? process.argv[idx + 1] : null;
}

function getResolvedArg(name, fallback = null) {
    const value = getArg(name);
    return value ? resolve(value) : fallback;
}

function classify(file) {
    const lower = file.toLowerCase();
    const tags = [];

    if (lower.includes("controller")) tags.push("api endpoint");
    if (lower.includes("consumer")) tags.push("message consumer");
    if (lower.includes("handler")) tags.push("request handling");
    if (lower.includes("repository")) tags.push("data access");
    if (lower.includes("service")) tags.push("business logic");
    if (lower.includes("registry")) tags.push("registration");
    if (lower.includes("middleware")) tags.push("pipeline middleware");
    if (lower.includes("page.tsx") || lower.includes("page.jsx") || lower.includes("/pages/")) tags.push("page ui");
    if (lower.includes("component")) tags.push("ui component");
    if (lower.includes("hook") || /use[A-Z]/.test(basename(file))) tags.push("react hook");
    if (lower.includes("query")) tags.push("data querying");
    if (lower.includes("command")) tags.push("command handling");
    if (lower.includes("event")) tags.push("event-related");
    return [...new Set(tags)];
}

function factToTag(kind) {
    return ({
        entrypoint: "entrypoint",
        "http-bootstrap": "http api",
        "route-handler": "request handling",
        "request-handler": "pipeline middleware",
        "message-consumer": "message consumer",
        "message-publisher": "event-related",
        service: "application service",
        "data-access": "persistence",
        "ui-surface": "page ui",
        "ui-component": "react component",
        "react-hook": "react hook",
        page: "page module",
        "external-integration": "external integration",
    })[kind] || null;
}

const repo = getResolvedArg("--repo", process.cwd());
const sigPath = getResolvedArg("--signatures");
const factsPath = getResolvedArg("--facts");
const out = getResolvedArg("--out", resolve(process.cwd(), "repo_index.json"));

const files = sync("**/*.{cs,ts,tsx,js,jsx,sql,py,cpp,cc,cxx,h,hpp,hh,hxx}", {
    cwd: repo,
    ignore: ["**/node_modules/**", "**/bin/**", "**/obj/**", "**/dist/**", "**/build/**"],
});

const signatures = sigPath && existsSync(sigPath) ? readJsonSync(sigPath) : {};
const facts = factsPath && existsSync(factsPath) ? readJsonSync(factsPath) : { byFile: {} };
const index = {};

for (const rawFile of files) {
    const file = rawFile.replaceAll('\\', "/");
    const tags = classify(file);
    const csharpSig = signatures.csharp?.[file];
    const tsSig = signatures.typescript?.[file];
    const pythonSig = signatures.python?.[file];
    const cppSig = signatures.cpp?.[file];

    if (csharpSig?.types?.some(t => t.name?.includes("Controller"))) tags.push("http api");
    if (csharpSig?.types?.some(t => t.name?.includes("Repository"))) tags.push("persistence");
    if (csharpSig?.types?.some(t => t.name?.includes("Service"))) tags.push("application service");

    if (tsSig?.components?.length) tags.push("react component");
    if (tsSig?.hooks?.length) tags.push("react hook");
    if (tsSig?.detections?.nodeEntrypoint) tags.push("entrypoint");
    if (tsSig?.detections?.httpBootstrap) tags.push("http api");
    if (tsSig?.detections?.likelyPage) tags.push("page module");

    if (pythonSig?.detections?.cli_entrypoint || pythonSig?.detections?.likely_main) tags.push("entrypoint");
    if (pythonSig?.detections?.flask_app || pythonSig?.detections?.fastapi_app || pythonSig?.detections?.django_view) tags.push("http api");
    if ((pythonSig?.routes || []).length) tags.push("request handling");
    if ((pythonSig?.classes || []).some(item => /service/i.test(item.name || ""))) tags.push("application service");

    if (cppSig?.detections?.cli_entrypoint || cppSig?.detections?.likely_main) tags.push("entrypoint");
    if (cppSig?.detections?.header_only) tags.push("header-only");
    if ((cppSig?.classes || []).some(item => /service/i.test(item.name || ""))) tags.push("application service");
    if ((cppSig?.imports || []).length) tags.push("external integration");

    for (const fact of facts.byFile?.[file] || []) {
        const tag = factToTag(fact.kind);
        if (tag) tags.push(tag);
    }

    if (tags.length) {
        index[file] = [...new Set(tags)].slice(0, 7);
    }
}

ensureDirSync(dirname(out));
writeJsonSync(out, index, { spaces: 2 });
