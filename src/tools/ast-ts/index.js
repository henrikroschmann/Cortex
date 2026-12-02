import fsExtra from "fs-extra";
const { readdirSync, ensureDirSync, writeJsonSync } = fsExtra;
import { join, extname, basename, resolve, relative, dirname } from "path";
import { JsxEmit, ScriptTarget, ModuleKind } from "typescript";
import { Node, Project, SyntaxKind } from "ts-morph";
import { collectResolvedCalls, collectClassCallables } from "./resolved-calls.js";

const IGNORED_DIRS = new Set([
    ".cortex",
    ".git",
    "bin",
    "build",
    "coverage",
    "dist",
    "node_modules",
    "obj",
    "out",
]);

function getArg(name) {
    const idx = process.argv.indexOf(name);
    return idx >= 0 ? process.argv[idx + 1] : null;
}

function unique(items) {
    return [...new Set(items.filter(Boolean))];
}

function collectSourceFilePaths(rootDir) {
    const files = [];
    const allowedExtensions = new Set([".js", ".jsx", ".ts", ".tsx"]);

    function walk(currentDir) {
        const entries = readdirSync(currentDir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = join(currentDir, entry.name);

            if (entry.isDirectory()) {
                if (IGNORED_DIRS.has(entry.name)) {
                    continue;
                }
                walk(fullPath);
                continue;
            }

            if (!entry.isFile()) continue;
            const extension = extname(entry.name).toLowerCase();
            if (allowedExtensions.has(extension)) {
                files.push(fullPath);
            }
        }
    }

    walk(rootDir);
    return files;
}

function hasJsx(node) {
    return node.getDescendants().some(descendant => Node.isJsxElement(descendant)
        || Node.isJsxSelfClosingElement(descendant)
        || Node.isJsxFragment(descendant));
}

function isTopLevelFunction(node) {
    return Node.isSourceFile(node.getParent());
}

function normalizeImportKind(declaration) {
    if (declaration.getNamespaceImport()) return "namespace";
    if (declaration.getDefaultImport()) return "default";
    if (declaration.getNamedImports().length > 0) return "named";
    return "side-effect";
}

function getImportSource(declaration) {
    const moduleSpecifier = declaration.compilerNode?.moduleSpecifier;
    if (moduleSpecifier && typeof moduleSpecifier.text === "string") {
        return moduleSpecifier.text;
    }

    try {
        return declaration.getModuleSpecifierValue();
    } catch {
        return null;
    }
}

function collectRequireImports(file) {
    const imports = [];

    for (const declaration of file.getVariableDeclarations()) {
        const initializer = declaration.getInitializer();
        if (!initializer || !Node.isCallExpression(initializer)) continue;
        if (initializer.getExpression().getText() !== "require") continue;

        const [firstArg] = initializer.getArguments();
        if (!firstArg || !Node.isStringLiteral(firstArg)) continue;

        imports.push({
            source: firstArg.getLiteralText(),
            kind: "require",
            local: declaration.getName(),
        });
    }

    return imports;
}

function collectExportAssignments(file) {
    const exportNames = [];

    for (const assignment of file.getDescendantsOfKind(SyntaxKind.BinaryExpression)) {
        const left = assignment.getLeft().getText();
        if (left === "module.exports") {
            exportNames.push("default");
            continue;
        }

        if (left.startsWith("module.exports.")) {
            exportNames.push(left.slice("module.exports.".length));
            continue;
        }

        if (left.startsWith("exports.")) {
            exportNames.push(left.slice("exports.".length));
        }
    }

    return exportNames;
}

function collectTopLevelFunctions(file, exportedNames) {
    const functions = [];

    for (const fn of file.getFunctions().filter(isTopLevelFunction)) {
        const name = fn.getName();
        if (!name) continue;

        functions.push({
            name,
            exported: exportedNames.has(name),
            async: fn.isAsync(),
            returnsJsx: hasJsx(fn),
        });
    }

    for (const declaration of file.getVariableDeclarations()) {
        const initializer = declaration.getInitializer();
        if (!initializer) continue;
        if (!Node.isArrowFunction(initializer) && !Node.isFunctionExpression(initializer)) continue;

        const statement = declaration.getFirstAncestorByKind(SyntaxKind.VariableStatement);
        if (!statement || !Node.isSourceFile(statement.getParent())) continue;

        functions.push({
            name: declaration.getName(),
            exported: exportedNames.has(declaration.getName()),
            async: initializer.isAsync ? initializer.isAsync() : false,
            returnsJsx: hasJsx(initializer),
        });
    }

    return functions;
}

function collectClasses(file, exportedNames) {
    return file.getClasses().map(classDecl => ({
        name: classDecl.getName(),
        exported: exportedNames.has(classDecl.getName() || ""),
        methods: classDecl.getMethods().map(method => method.getName()),
    })).filter(classDecl => classDecl.name);
}

function collectCalls(file) {
    return unique(file.getDescendantsOfKind(SyntaxKind.CallExpression).map(call => {
        const text = call.getExpression().getText().trim();
        return text.length <= 120 ? text : `${text.slice(0, 117)}...`;
    })).slice(0, 50);
}

function lineForNode(node) {
    return node.getSourceFile().getLineAndColumnAtPos(node.getStart()).line;
}

function literalText(node) {
    if (!node) return null;
    if (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) return node.getLiteralText();
    return null;
}

function enclosingCallableName(node) {
    const fn = node.getFirstAncestor(ancestor =>
        Node.isFunctionDeclaration(ancestor)
        || Node.isMethodDeclaration(ancestor)
        || Node.isArrowFunction(ancestor)
        || Node.isFunctionExpression(ancestor)
    );
    if (!fn) return null;
    if (Node.isFunctionDeclaration(fn) || Node.isMethodDeclaration(fn)) return fn.getName?.() || null;

    const variable = fn.getFirstAncestorByKind(SyntaxKind.VariableDeclaration);
    if (variable) return variable.getName();

    const property = fn.getFirstAncestorByKind(SyntaxKind.PropertyAssignment);
    if (property) return property.getName();

    return null;
}

function handlerName(node) {
    if (!node) return null;
    if (Node.isIdentifier(node)) return node.getText();
    if (Node.isPropertyAccessExpression(node)) return node.getName();
    return null;
}

function collectExpressRoutes(file) {
    const routes = [];
    const methods = new Set(["get", "post", "put", "patch", "delete", "all", "use"]);

    for (const call of file.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expression = call.getExpression();
        if (!Node.isPropertyAccessExpression(expression)) continue;

        const method = expression.getName().toLowerCase();
        if (!methods.has(method)) continue;

        const receiver = expression.getExpression().getText();
        if (!/^(app|router|server|api|routes)$/.test(receiver) && !receiver.endsWith("Router")) continue;

        const path = literalText(call.getArguments()[0]);
        if (!path) continue;
        const handler = handlerName(call.getArguments()[1]);

        routes.push({
            method: method === "use" ? "middleware" : method.toUpperCase(),
            path,
            receiver,
            handler,
            line: lineForNode(call),
        });
    }

    return routes;
}

function collectEventSignals(file) {
    const publishes = [];
    const subscribes = [];

    for (const call of file.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expression = call.getExpression();
        const expressionText = expression.getText();
        const firstArg = literalText(call.getArguments()[0]);
        const line = lineForNode(call);

        if (/\b(publish|emit|dispatch|send)\b/i.test(expressionText)) {
            publishes.push({
                name: firstArg || expressionText,
                invocation: expressionText,
                sourceFunction: enclosingCallableName(call),
                line,
            });
        }

        if (/\b(subscribe|consume|on|handle)\b/i.test(expressionText) && firstArg) {
            subscribes.push({
                name: firstArg,
                invocation: expressionText,
                sourceFunction: enclosingCallableName(call),
                line,
            });
        }
    }

    return {
        publishes: unique(publishes.map(item => JSON.stringify(item))).map(item => JSON.parse(item)).slice(0, 25),
        subscribes: unique(subscribes.map(item => JSON.stringify(item))).map(item => JSON.parse(item)).slice(0, 25),
    };
}

function collectConfigSignals(file) {
    const configKeys = [];
    const featureFlags = [];

    for (const access of file.getDescendantsOfKind(SyntaxKind.PropertyAccessExpression)) {
        const text = access.getText();
        const match = text.match(/^process\.env\.([A-Za-z_][A-Za-z0-9_]*)$/);
        if (match) {
            configKeys.push({ key: match[1], line: lineForNode(access) });
        }
    }

    for (const call of file.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expressionText = call.getExpression().getText();
        const firstArg = literalText(call.getArguments()[0]);
        if (!firstArg) continue;

        // Require an explicit flag-like API and a key-shaped string, not
        // an arbitrary test description, log message or assertion literal.
        if (/(?:^|\.)(?:useFeatureFlag|isFeatureEnabled|isFeatureFlagEnabled|getFeatureFlag|evaluateFeatureFlag|useFlag|isFlagEnabled|getFlag|variation|boolVariation)$/i.test(expressionText) &&
            /^[A-Za-z0-9_][A-Za-z0-9_.:\/-]{0,127}$/.test(firstArg)) {
            featureFlags.push({ key: firstArg, invocation: expressionText, line: lineForNode(call) });
        }
    }

    return {
        configKeys: unique(configKeys.map(item => JSON.stringify(item))).map(item => JSON.parse(item)).slice(0, 25),
        featureFlags: unique(featureFlags.map(item => JSON.stringify(item))).map(item => JSON.parse(item)).slice(0, 25),
    };
}

function collectHttpCalls(file) {
    const httpCalls = [];

    for (const call of file.getDescendantsOfKind(SyntaxKind.CallExpression)) {
        const expressionText = call.getExpression().getText();
        const firstArg = literalText(call.getArguments()[0]);
        if (!firstArg) continue;

        const isFetch = expressionText === "fetch" || expressionText.endsWith(".fetch");
        const isAxios = /^axios\.(get|post|put|patch|delete|request)$/i.test(expressionText)
            || (/\.(get|post|put|patch|delete|request)$/i.test(expressionText) && /http|client|api|axios/i.test(expressionText));
        if (!isFetch && !isAxios) continue;

        httpCalls.push({
            target: firstArg,
            invocation: expressionText,
            sourceFunction: enclosingCallableName(call),
            line: lineForNode(call),
        });
    }

    return unique(httpCalls.map(item => JSON.stringify(item))).map(item => JSON.parse(item)).slice(0, 25);
}

function detectFrameworks(imports, calls) {
    const sources = new Set(imports.map(entry => entry.source));
    return {
        react: sources.has("react") || calls.some(call => call.startsWith("React.")),
        express: sources.has("express") || calls.some(call => call.includes("express") || call.endsWith(".Router")),
        http: sources.has("http") || sources.has("https") || calls.some(call => call.includes("createServer")),
    };
}

function detectFileSignals(rel, file, imports, calls, functions, classes) {
    const base = basename(rel).toLowerCase();
    const frameworks = detectFrameworks(imports, calls);
    const hasListen = calls.some(call => call.endsWith(".listen") || call === "listen");
    const hasRouter = calls.some(call => call.endsWith(".Router") || call === "Router" || call.endsWith(".use"));
    const hasJsxFile = file.getDescendants().some(descendant => Node.isJsxElement(descendant)
        || Node.isJsxSelfClosingElement(descendant)
        || Node.isJsxFragment(descendant));
    const likelyEntrypointName = ["index.js", "index.jsx", "index.ts", "index.tsx", "main.js", "main.ts", "server.js", "server.ts", "app.js", "app.ts"].includes(base);

    return {
        nodeEntrypoint: likelyEntrypointName || hasListen || calls.some(call => call.includes("createServer")),
        httpBootstrap: hasListen || (frameworks.express && (base.includes("server") || base.includes("app") || hasRouter)),
        expressRouter: frameworks.express && hasRouter,
        reactComponentFile: hasJsxFile || functions.some(fn => fn.returnsJsx) || classes.some(classDecl => /^[A-Z]/.test(classDecl.name || "")),
        likelyPage: /^page\.(jsx?|tsx?)$/i.test(base) || rel.includes("/pages/") || rel.includes("/app/"),
        commonJs: imports.some(entry => entry.kind === "require") || file.getText().includes("module.exports") || file.getText().includes("exports."),
    };
}

const repo = resolve(getArg("--repo"));
const out = resolve(getArg("--out"));

const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: {
        allowJs: true,
        checkJs: false,
        jsx: JsxEmit.Preserve,
        target: ScriptTarget.ESNext,
        module: ModuleKind.ESNext,
    },
});

const sourcePaths = collectSourceFilePaths(repo);
const knownFiles = new Set(sourcePaths.map(path => resolve(path).replaceAll("\\", "/")));
for (const sourcePath of sourcePaths) {
    project.addSourceFileAtPathIfExists(sourcePath);
}

const result = {};

for (const file of project.getSourceFiles()) {
    const filePath = file.getFilePath();
    const relativeParts = relative(repo, filePath).split(/[\\/]/);
    if (relativeParts.some(part => IGNORED_DIRS.has(part))) {
        continue;
    }

    const rel = relative(repo, filePath).replace(/\\/g, "/");
    const ext = extname(rel).toLowerCase();
    const language = ext === ".ts" || ext === ".tsx" ? "typescript" : "javascript";

    const imports = [
        ...file.getImportDeclarations()
            .map(declaration => {
                const source = getImportSource(declaration);
                if (!source) return null;

                return {
                    source,
                    kind: normalizeImportKind(declaration),
                };
            })
            .filter(Boolean),
        ...collectRequireImports(file),
    ];

    const exportNames = unique([
        ...file.getExportedDeclarations().keys(),
        ...collectExportAssignments(file),
    ]);
    const exportedNames = new Set(exportNames);

    const functions = collectTopLevelFunctions(file, exportedNames);
    const components = unique(functions
        .filter(fn => /^[A-Z]/.test(fn.name || "") && (fn.returnsJsx || ext === ".jsx" || ext === ".tsx"))
        .map(fn => fn.name));
    const hooks = unique(functions.filter(fn => /^use[A-Z]/.test(fn.name || "")).map(fn => fn.name));
    const classes = collectClasses(file, exportedNames);
    const classCallables = collectClassCallables(file);
    const calls = collectCalls(file);
    const resolved = collectResolvedCalls(file, repo, knownFiles);
    const routes = collectExpressRoutes(file);
    const events = collectEventSignals(file);
    const config = collectConfigSignals(file);
    const httpCalls = collectHttpCalls(file);
    const detections = detectFileSignals(rel, file, imports, calls, functions, classes);

    if (
        imports.length
        || exportNames.length
        || functions.length
        || components.length
        || hooks.length
        || classes.length
        || routes.length
        || events.publishes.length
        || events.subscribes.length
        || httpCalls.length
        || config.configKeys.length
        || config.featureFlags.length
        || resolved.coverage.total
        || Object.values(detections).some(Boolean)
    ) {
        result[rel] = {
            language,
            jsx: ext === ".jsx" || ext === ".tsx",
            imports,
            exports: exportNames,
            functions,
            components,
            hooks,
            classes,
            classCallables,
            calls,
            resolvedCalls: resolved.calls,
            callCoverage: resolved.coverage,
            routes,
            events,
            httpCalls,
            config,
            detections,
        };
    }
}

ensureDirSync(dirname(out));
writeJsonSync(out, result, { spaces: 2 });
