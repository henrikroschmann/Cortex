import fsExtra from "fs-extra";
const { readdirSync, ensureDirSync, writeJsonSync } = fsExtra;
import { join, extname, basename, resolve, sep, relative, dirname } from "path";
import { JsxEmit, ScriptTarget, ModuleKind } from "typescript";
import { Node, Project, SyntaxKind } from "ts-morph";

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
                if (entry.name === "node_modules" || entry.name === "dist" || entry.name === "build") {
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

project.addSourceFilesAtPaths(join(repo, "**/*.js"));
project.addSourceFilesAtPaths(join(repo, "**/*.jsx"));
project.addSourceFilesAtPaths(join(repo, "**/*.ts"));
project.addSourceFilesAtPaths(join(repo, "**/*.tsx"));

for (const sourcePath of collectSourceFilePaths(repo)) {
    project.addSourceFileAtPathIfExists(sourcePath);
}

const result = {};

for (const file of project.getSourceFiles()) {
    const filePath = file.getFilePath();
    if (filePath.includes("node_modules") || filePath.includes(`${sep}dist${sep}`) || filePath.includes(`${sep}build${sep}`)) {
        continue;
    }

    const rel = relative(repo, filePath).replace(/\\/g, "/");
    const ext = extname(rel).toLowerCase();
    const language = ext === ".ts" || ext === ".tsx" ? "typescript" : "javascript";

    const imports = [
        ...file.getImportDeclarations().map(declaration => ({
            source: declaration.getModuleSpecifierValue(),
            kind: normalizeImportKind(declaration),
        })),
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
    const calls = collectCalls(file);
    const detections = detectFileSignals(rel, file, imports, calls, functions, classes);

    if (
        imports.length
        || exportNames.length
        || functions.length
        || components.length
        || hooks.length
        || classes.length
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
            calls,
            detections,
        };
    }
}

ensureDirSync(dirname(out));
writeJsonSync(out, result, { spaces: 2 });
