import fsExtra from "fs-extra";
const { existsSync, readJsonSync, ensureDirSync, writeJsonSync } = fsExtra;
import { resolve, basename, dirname } from "node:path";
import { csharpMemberId, csharpTypeId, tsSymbolId } from "../../core/graph/identity.js";

function getArg(name) {
    const idx = process.argv.indexOf(name);
    return idx >= 0 ? process.argv[idx + 1] : null;
}

function addFact(store, file, kind, name, confidence, detector, reason, metadata = {}) {
    const fact = {
        file,
        kind,
        name,
        confidence,
        provenance: {
            file,
            symbol: name || null,
            reason,
            detector,
            confidence,
            line: metadata.line ?? metadata.location?.startLine ?? null,
        },
        ...metadata,
    };

    store.facts.push(fact);
    store.byFile[file] = store.byFile[file] || [];
    store.byFile[file].push(fact);
}

function hasNameMatch(value, keywords) {
    const lower = String(value || "").toLowerCase();
    return keywords.some(keyword => lower.includes(keyword));
}

const repo = resolve(getArg("--repo"));
const signaturesPath = resolve(getArg("--signatures"));
const out = resolve(getArg("--out"));

const signatures = existsSync(signaturesPath) ? readJsonSync(signaturesPath) : {};
const result = {
    generatedAtUtc: new Date().toISOString(),
    repoPath: repo,
    facts: [],
    byFile: {},
};

for (const [file, tsSig] of Object.entries(signatures.typescript || {})) {
    const imports = tsSig.imports || [];
    const functions = tsSig.functions || [];
    const classes = tsSig.classes || [];
    const components = tsSig.components || [];
    const hooks = tsSig.hooks || [];
    const detections = tsSig.detections || {};
    const routes = tsSig.routes || [];
    const events = tsSig.events || {};
    const config = tsSig.config || {};

    if (detections.nodeEntrypoint) {
        addFact(result, file, "entrypoint", basename(file), 0.9, "js-entrypoint", "File bootstrap pattern or listen/createServer usage detected.");
    }
    if (detections.httpBootstrap) {
        addFact(result, file, "http-bootstrap", basename(file), 0.87, "http-bootstrap", "HTTP bootstrap behavior inferred from imports and call expressions.");
    }
    if (detections.expressRouter) {
        addFact(result, file, "route-handler", basename(file), 0.82, "express-router", "Express router or middleware usage detected.");
    }
    routes.forEach(route => {
        addFact(result, file, "api-endpoint", `${route.method || "ANY"} ${route.path}`, 0.9, "ts-express-route", "Express-style route call detected.", {
            route,
            line: route.line,
            typed: true,
            language: "typescript",
            subjectSymbolId: route.handler ? tsSymbolId(file, route.handler) : null,
        });
    });
    if (detections.reactComponentFile) {
        addFact(result, file, "ui-surface", basename(file), 0.8, "react-surface", "JSX or React component patterns detected.");
    }
    if (detections.likelyPage) {
        addFact(result, file, "page", basename(file), 0.84, "page-convention", "Page-style filename or directory convention detected.");
    }

    components.forEach(name => {
        addFact(result, file, "ui-component", name, 0.92, "component-signature", "PascalCase function or JSX component export detected.");
    });
    hooks.forEach(name => {
        addFact(result, file, "react-hook", name, 0.94, "hook-signature", "React hook naming pattern detected.");
    });

    functions.forEach(fn => {
        if (hasNameMatch(fn.name, ["service"])) {
            addFact(result, file, "service", fn.name, 0.76, "function-name", "Function name indicates service behavior.");
        }
        if (hasNameMatch(fn.name, ["handler", "middleware"])) {
            addFact(result, file, "request-handler", fn.name, 0.72, "function-name", "Function name indicates handler or middleware behavior.");
        }
        if (hasNameMatch(fn.name, ["consumer", "subscribe"])) {
            addFact(result, file, "message-consumer", fn.name, 0.7, "function-name", "Function name indicates consumer behavior.");
        }
        if (hasNameMatch(fn.name, ["publish", "emit", "dispatch"])) {
            addFact(result, file, "message-publisher", fn.name, 0.68, "function-name", "Function name indicates publisher behavior.");
        }
    });

    classes.forEach(classDecl => {
        if (hasNameMatch(classDecl.name, ["service"])) {
            addFact(result, file, "service", classDecl.name, 0.86, "class-name", "Class name indicates service behavior.");
        }
        if (hasNameMatch(classDecl.name, ["repository", "store", "query"])) {
            addFact(result, file, "data-access", classDecl.name, 0.88, "class-name", "Class name indicates repository or query behavior.");
        }
    });

    if (hasNameMatch(file, ["repository", "store", "query", "model"])) {
        addFact(result, file, "data-access", basename(file), 0.66, "file-name", "File name indicates persistence or querying.");
    }
    if (hasNameMatch(file, ["service"])) {
        addFact(result, file, "service", basename(file), 0.64, "file-name", "File name indicates service behavior.");
    }
    if (hasNameMatch(file, ["middleware"])) {
        addFact(result, file, "request-handler", basename(file), 0.64, "file-name", "File name indicates middleware behavior.");
    }

    imports
        .filter(entry => entry.source && !entry.source.startsWith("."))
        .slice(0, 8)
        .forEach(entry => {
            addFact(result, file, "external-integration", entry.source, 0.55, "package-import", "External package import detected.");
        });

    (events.publishes || []).forEach(item => {
        addFact(result, file, "event-publisher", item.name, 0.78, "ts-event-publish-call", "Publish-like invocation detected.", {
            event: item,
            line: item.line,
            typed: true,
            language: "typescript",
            subjectSymbolId: item.sourceFunction ? tsSymbolId(file, item.sourceFunction) : null,
        });
    });
    (events.subscribes || []).forEach(item => {
        addFact(result, file, "event-subscriber", item.name, 0.78, "ts-event-subscribe-call", "Subscribe-like invocation detected.", {
            event: item,
            line: item.line,
            typed: true,
            language: "typescript",
            subjectSymbolId: item.sourceFunction ? tsSymbolId(file, item.sourceFunction) : null,
        });
    });
    (config.configKeys || []).forEach(item => {
        addFact(result, file, "config-key", item.key, 0.82, "ts-process-env", "process.env configuration key detected.", {
            config: item,
            line: item.line,
            typed: true,
        });
    });
    (config.featureFlags || []).forEach(item => {
        if(!/^[A-Za-z0-9_][A-Za-z0-9_.:\/-]{0,127}$/.test(item.key || "")) return;
        addFact(result, file, "feature-flag", item.key, 0.76, "ts-feature-flag-call", "Feature flag style invocation detected (syntactic candidate).", {
            featureFlag: item,
            line: item.line,
            typed: true,
        });
    });
}

for (const [file, csharpSig] of Object.entries(signatures.csharp || {})) {
    const types = csharpSig.types || [];
    const namespaceName = csharpSig.namespace || "";

    types.forEach(typeDecl => {
        const typeId = csharpTypeId(namespaceName, typeDecl.name);
        (typeDecl.routes || []).forEach(route => {
            const target = route.target && route.target !== typeDecl.name ? route.target : null;
            addFact(result, file, "api-endpoint", `${route.method || "ANY"} ${route.path || typeDecl.name}`, 0.92, "csharp-aspnet-route", "ASP.NET route attribute detected.", {
                route: { ...route, controller: typeDecl.name },
                line: route.line,
                typed: true,
                language: "csharp",
                namespace: namespaceName,
                typeName: typeDecl.name,
                subjectSymbolId: target ? csharpMemberId(typeId, target) : typeId,
            });
        });
        if (hasNameMatch(typeDecl.name, ["controller"])) {
            addFact(result, file, "entrypoint", typeDecl.name, 0.91, "csharp-controller", "Controller type indicates HTTP entrypoint.");
        }
        if (hasNameMatch(typeDecl.name, ["repository"])) {
            addFact(result, file, "data-access", typeDecl.name, 0.9, "csharp-repository", "Repository type indicates persistence layer.");
        }
        if (hasNameMatch(typeDecl.name, ["service"])) {
            addFact(result, file, "service", typeDecl.name, 0.88, "csharp-service", "Service type indicates application behavior.");
        }
        if (hasNameMatch(typeDecl.name, ["middleware"])) {
            addFact(result, file, "request-handler", typeDecl.name, 0.78, "csharp-middleware", "Middleware type indicates pipeline behavior.");
        }
        (typeDecl.events?.publishes || []).forEach(item => {
            const sourceMember = item.sourceMember || null;
            addFact(result, file, "event-publisher", item.name, 0.8, "csharp-event-publish-call", "Publish-like invocation detected.", {
                event: item,
                line: item.line,
                typed: true,
                language: "csharp",
                namespace: namespaceName,
                typeName: typeDecl.name,
                subjectSymbolId: sourceMember ? csharpMemberId(typeId, sourceMember) : typeId,
            });
        });
        (typeDecl.events?.subscribes || []).forEach(item => {
            const sourceMember = item.sourceMember || null;
            addFact(result, file, "event-subscriber", item.name, 0.8, "csharp-event-subscribe-call", "Subscribe-like invocation detected.", {
                event: item,
                line: item.line,
                typed: true,
                language: "csharp",
                namespace: namespaceName,
                typeName: typeDecl.name,
                subjectSymbolId: sourceMember ? csharpMemberId(typeId, sourceMember) : typeId,
            });
        });
        (typeDecl.config?.configKeys || []).forEach(item => {
            addFact(result, file, "config-key", item.key, 0.82, "csharp-configuration-call", "Configuration key access detected.", {
                config: item,
                line: item.line,
                typed: true,
            });
        });
        (typeDecl.config?.featureFlags || []).forEach(item => {
            addFact(result, file, "feature-flag", item.key, 0.76, "csharp-feature-flag-call", "Feature flag style configuration access detected.", {
                featureFlag: item,
                line: item.line,
                typed: true,
            });
        });
        (typeDecl.dataEntities || []).forEach(item => {
            addFact(result, file, "data-entity", item.entity, 0.86, "csharp-dbset", "DbSet property detected.", {
                dataEntity: item,
                line: item.line,
                typed: true,
            });
        });
    });
}

for (const [file, pySig] of Object.entries(signatures.python || {})) {
    const imports = pySig.imports || [];
    const functions = pySig.functions || [];
    const classes = pySig.classes || [];
    const routes = pySig.routes || [];
    const events = pySig.events || {};
    const config = pySig.config || {};
    const detections = pySig.detections || {};

    if (detections.cli_entrypoint || detections.likely_main) {
        addFact(result, file, "entrypoint", basename(file), 0.88, "python-entrypoint", "Python entrypoint patterns detected.");
    }

    if (detections.flask_app || detections.fastapi_app || detections.django_view) {
        addFact(result, file, "route-handler", basename(file), 0.84, "python-framework", "Python web framework patterns detected.");
    }

    routes.forEach(route => {
        addFact(result, file, "api-endpoint", `${route.method || "ANY"} ${route.path}`, 0.9, "python-route", "Framework route declaration detected.", {
            route,
            line: route.line,
            typed: true,
            language: "python",
        });
    });

    functions.forEach(fn => {
        if (hasNameMatch(fn.name, ["service"])) {
            addFact(result, file, "service", fn.name, 0.76, "python-function-name", "Function name indicates service behavior.");
        }
        if (hasNameMatch(fn.name, ["handler", "middleware"])) {
            addFact(result, file, "request-handler", fn.name, 0.72, "python-function-name", "Function name indicates handler behavior.");
        }
    });

    classes.forEach(classDecl => {
        if (hasNameMatch(classDecl.name, ["service"])) {
            addFact(result, file, "service", classDecl.name, 0.82, "python-class-name", "Class name indicates service behavior.");
        }
        if (hasNameMatch(classDecl.name, ["repository", "store", "query"])) {
            addFact(result, file, "data-access", classDecl.name, 0.84, "python-class-name", "Class name indicates data access behavior.");
        }
    });

    imports
        .filter(entry => entry.source && !entry.source.startsWith("."))
        .slice(0, 8)
        .forEach(entry => {
            addFact(result, file, "external-integration", entry.source, 0.55, "python-import", "External Python package import detected.");
        });

    (events.publishes || []).forEach(item => {
        addFact(result, file, "event-publisher", item.name, 0.78, "python-event-publish", "Publish-like Python invocation detected.", {
            event: item,
            line: item.line,
            typed: true,
            language: "python",
        });
    });

    (events.subscribes || []).forEach(item => {
        addFact(result, file, "event-subscriber", item.name, 0.78, "python-event-subscribe", "Subscribe-like Python invocation detected.", {
            event: item,
            line: item.line,
            typed: true,
            language: "python",
        });
    });

    (config.config_keys || []).forEach(item => {
        addFact(result, file, "config-key", item.key, 0.82, "python-config", "Python configuration key access detected.", {
            config: item,
            line: item.line,
            typed: true,
        });
    });

    (config.feature_flags || []).forEach(item => {
        addFact(result, file, "feature-flag", item.key, 0.76, "python-feature-flag", "Python feature-flag-style key access detected.", {
            featureFlag: item,
            line: item.line,
            typed: true,
        });
    });
}

for (const [file, cppSig] of Object.entries(signatures.cpp || {})) {
    const imports = cppSig.imports || [];
    const functions = cppSig.functions || [];
    const classes = cppSig.classes || [];
    const events = cppSig.events || {};
    const config = cppSig.config || {};
    const detections = cppSig.detections || {};

    if (detections.cli_entrypoint || detections.likely_main) {
        addFact(result, file, "entrypoint", basename(file), 0.87, "cpp-entrypoint", "C++ main entrypoint detected.");
    }

    functions.forEach(fn => {
        if (hasNameMatch(fn.name, ["service"])) {
            addFact(result, file, "service", fn.name, 0.74, "cpp-function-name", "Function name indicates service behavior.");
        }
        if (hasNameMatch(fn.name, ["handler", "middleware"])) {
            addFact(result, file, "request-handler", fn.name, 0.7, "cpp-function-name", "Function name indicates handler behavior.");
        }
    });

    classes.forEach(classDecl => {
        if (hasNameMatch(classDecl.name, ["service"])) {
            addFact(result, file, "service", classDecl.name, 0.8, "cpp-class-name", "Class name indicates service behavior.");
        }
        if (hasNameMatch(classDecl.name, ["repository", "store", "query"])) {
            addFact(result, file, "data-access", classDecl.name, 0.82, "cpp-class-name", "Class name indicates data access behavior.");
        }
    });

    imports
        .filter(entry => entry.source)
        .slice(0, 8)
        .forEach(entry => {
            addFact(result, file, "external-integration", entry.source, 0.52, "cpp-include", "C++ include dependency detected.");
        });

    (events.publishes || []).forEach(item => {
        addFact(result, file, "event-publisher", item.name, 0.74, "cpp-event-publish", "Publish-like C++ invocation detected.", {
            event: item,
            line: item.line,
            typed: true,
            language: "cpp",
        });
    });

    (events.subscribes || []).forEach(item => {
        addFact(result, file, "event-subscriber", item.name, 0.74, "cpp-event-subscribe", "Subscribe-like C++ invocation detected.", {
            event: item,
            line: item.line,
            typed: true,
            language: "cpp",
        });
    });

    (config.config_keys || []).forEach(item => {
        addFact(result, file, "config-key", item.key, 0.8, "cpp-config", "C++ configuration key access detected.", {
            config: item,
            line: item.line,
            typed: true,
        });
    });

    (config.feature_flags || []).forEach(item => {
        addFact(result, file, "feature-flag", item.key, 0.74, "cpp-feature-flag", "C++ feature-flag-style key access detected.", {
            featureFlag: item,
            line: item.line,
            typed: true,
        });
    });
}

ensureDirSync(dirname(out));
writeJsonSync(out, result);
