import fsExtra from "fs-extra";
const { readdirSync, readFileSync, ensureDirSync, writeJsonSync } = fsExtra;
import { join, resolve, relative, extname, dirname, basename } from "node:path";

const SOURCE_EXTENSIONS = new Set([".cpp", ".cc", ".cxx"]);
const HEADER_EXTENSIONS = new Set([".h", ".hpp", ".hh", ".hxx"]);
const ALL_EXTENSIONS = new Set([...SOURCE_EXTENSIONS, ...HEADER_EXTENSIONS]);
const IGNORE_DIRS = new Set(["node_modules", "dist", "build", ".git", "bin", "obj", "out"]);

const KEYWORDS = new Set([
  // control flow
  "if", "else", "for", "while", "do", "switch", "case", "catch", "try", "throw",
  "return", "break", "continue",
  // operators / casts
  "sizeof", "decltype", "new", "delete", "alignof", "typeid", "noexcept",
  "static_cast", "dynamic_cast", "reinterpret_cast", "const_cast",
  // literals / type keywords that appear before (
  "nullptr", "true", "false",
  "int", "void", "bool", "char", "auto", "long", "short",
  "float", "double", "unsigned", "signed",
]);

function getArg(name) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 ? process.argv[idx + 1] : null;
}

function unique(items) {
  return [...new Set(items.filter(Boolean))];
}

function collectCppPaths(rootDir) {
  const files = [];

  function walk(currentDir) {
    for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
      const fullPath = join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORE_DIRS.has(entry.name)) {
          continue;
        }
        walk(fullPath);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      const extension = extname(entry.name).toLowerCase();
      if (ALL_EXTENSIONS.has(extension)) {
        files.push(fullPath);
      }
    }
  }

  walk(rootDir);
  return files;
}

function lineForIndex(source, index) {
  return source.slice(0, index).split(/\r?\n/).length;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s+)\/\/.*$/gm, "$1");
}

function parseIncludes(source) {
  const includes = [];
  const includeRegex = /^\s*#\s*include\s*([<"])([^>"]+)[>"]/gm;
  for (const match of source.matchAll(includeRegex)) {
    includes.push({
      source: match[2],
      kind: match[1] === "<" ? "system" : "local",
      line: lineForIndex(source, match.index || 0),
    });
  }
  return includes;
}

function parseFunctions(source) {
  // Map keyed by name — member definitions take precedence over free-function matches.
  const byName = new Map();

  const memberRegex = /(?:^|\n)\s*(?:inline\s+|static\s+|constexpr\s+|virtual\s+|friend\s+|extern\s+)*[A-Za-z_][\w:<>,\s*&~]*\s+([A-Za-z_]\w*)::([A-Za-z_]\w*)\s*\(([^;{}]*)\)\s*(?:const\s*)?(?:noexcept\s*)?(?:->\s*[A-Za-z_][\w:<>,\s*&]+\s*)?\{/g;

  // Track class names found via member definitions so freeRegex can skip bare class-name matches.
  const memberClassNames = new Set();

  for (const match of source.matchAll(memberRegex)) {
    const className = match[1];
    const methodName = match[2];
    memberClassNames.add(className);
    const qualifiedName = `${className}::${methodName}`;
    const signature = `${qualifiedName}(${(match[3] || "").trim()})`;
    if (!byName.has(qualifiedName)) {
      byName.set(qualifiedName, {
        name: qualifiedName,
        signature,
        line: lineForIndex(source, match.index || 0),
        is_method: true,
      });
    }
  }

  const freeRegex = /(?:^|\n)\s*(?:inline\s+|static\s+|constexpr\s+|extern\s+)*[A-Za-z_][\w:<>,\s*&~]*\s+([A-Za-z_]\w*)\s*\(([^;{}]*)\)\s*(?:const\s*)?(?:noexcept\s*)?(?:->\s*[A-Za-z_][\w:<>,\s*&]+\s*)?\{/g;
  for (const match of source.matchAll(freeRegex)) {
    const name = match[1];

    // Skip language keywords and primitive-type casts.
    if (KEYWORDS.has(name)) {
      continue;
    }

    // Skip names that are known class prefixes — they would be a duplicate of a member entry.
    if (memberClassNames.has(name)) {
      continue;
    }

    // Skip when the match follows a `::` token (already captured as a member definition).
    const prefix = source.slice(Math.max(0, (match.index || 0) - 80), match.index || 0);
    if (/::\s*$/.test(prefix)) {
      continue;
    }

    const signature = `${name}(${(match[2] || "").trim()})`;
    // Only add when not already recorded as a member function.
    if (!byName.has(name)) {
      byName.set(name, {
        name,
        signature,
        line: lineForIndex(source, match.index || 0),
        is_method: false,
      });
    }
  }

  return [...byName.values()];
}

function findMatchingBrace(source, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function parseClasses(source) {
  const classes = [];
  const classRegex = /(?:^|\n)\s*(class|struct)\s+([A-Za-z_]\w*)(?:\s*:\s*([^\{]+))?\s*\{/g;

  for (const match of source.matchAll(classRegex)) {
    const kind = match[1];
    const name = match[2];
    const basesRaw = (match[3] || "").trim();
    const openIndex = source.indexOf("{", match.index || 0);
    const closeIndex = openIndex >= 0 ? findMatchingBrace(source, openIndex) : -1;
    const body = openIndex >= 0 && closeIndex > openIndex ? source.slice(openIndex + 1, closeIndex) : "";

    const methods = [];
    const methodRegex = /(?:^|\n)\s*(?:virtual\s+|static\s+|inline\s+|constexpr\s+|explicit\s+)*[A-Za-z_][\w:<>,\s*&~]*\s+([A-Za-z_]\w*)\s*\(([^;{}]*)\)\s*(?:const\s*)?(?:noexcept\s*)?(?:override\s*)?(?:final\s*)?(?:=\s*(?:0|default|delete)\s*)?(?:;|\{)/g;
    for (const methodMatch of body.matchAll(methodRegex)) {
      const methodName = methodMatch[1];
      if (KEYWORDS.has(methodName)) {
        continue;
      }
      // Skip names that look like types (PascalCase used as a return type leaked into capture).
      // A method name followed immediately by `::` is a qualified type, not a method.
      const afterName = body.slice((methodMatch.index || 0) + methodMatch[0].length);
      if (/^\s*::/.test(afterName)) {
        continue;
      }
      methods.push(methodName);
    }

    const baseNames = basesRaw
      ? basesRaw.split(",").map(item => item.trim().replace(/^(public|private|protected)\s+/, "")).filter(Boolean)
      : [];

    classes.push({
      kind,
      name,
      bases: baseNames,
      methods: unique(methods).slice(0, 100),
      line: lineForIndex(source, match.index || 0),
    });
  }

  return classes;
}

function parseCalls(source) {
  const calls = [];
  const callRegex = /\b([A-Za-z_]\w*(?:::[A-Za-z_]\w*)?)\s*\(/g;
  for (const match of source.matchAll(callRegex)) {
    const name = match[1];
    if (KEYWORDS.has(name)) {
      continue;
    }
    calls.push(name);
  }
  return unique(calls).slice(0, 120);
}

function parseEventsAndConfig(source) {
  const publishes = [];
  const subscribes = [];
  const configKeys = [];
  const featureFlags = [];

  for (const match of source.matchAll(/\b(publish|emit|dispatch|send)\s*\(\s*"([^"]+)"/gi)) {
    publishes.push({
      name: match[2],
      invocation: match[1],
      line: lineForIndex(source, match.index || 0),
    });
  }

  for (const match of source.matchAll(/\b(subscribe|consume|on|handle)\s*\(\s*"([^"]+)"/gi)) {
    subscribes.push({
      name: match[2],
      invocation: match[1],
      line: lineForIndex(source, match.index || 0),
    });
  }

  for (const match of source.matchAll(/\bgetenv\s*\(\s*"([A-Za-z_][A-Za-z0-9_]*)"\s*\)/g)) {
    configKeys.push({
      key: match[1],
      access: "getenv",
      line: lineForIndex(source, match.index || 0),
    });
  }

  for (const item of configKeys) {
    if (/feature|flag/i.test(item.key)) {
      featureFlags.push(item);
    }
  }

  return {
    events: {
      publishes: unique(publishes.map(item => JSON.stringify(item))).map(item => JSON.parse(item)).slice(0, 25),
      subscribes: unique(subscribes.map(item => JSON.stringify(item))).map(item => JSON.parse(item)).slice(0, 25),
    },
    config: {
      config_keys: unique(configKeys.map(item => JSON.stringify(item))).map(item => JSON.parse(item)).slice(0, 25),
      feature_flags: unique(featureFlags.map(item => JSON.stringify(item))).map(item => JSON.parse(item)).slice(0, 25),
    },
  };
}

function parseHttpCalls(source) {
  const calls = [];
  for (const match of source.matchAll(/\b(curl_easy_perform|curl_easy_setopt|http_get|http_post)\s*\(/g)) {
    calls.push({
      client: "cpp-http",
      method: "CALL",
      target: match[1],
      line: lineForIndex(source, match.index || 0),
    });
  }
  return calls;
}

function detectFileSignals(filePath, source, allFilesSet) {
  const extension = extname(filePath).toLowerCase();
  const stem = basename(filePath, extension);
  const hasMain = /\bint\s+main\s*\(/.test(source);
  const isHeader = HEADER_EXTENSIONS.has(extension);
  const hasPairedSource = [".cpp", ".cc", ".cxx"].some(ext => allFilesSet.has(`${stem}${ext}`));

  return {
    cli_entrypoint: hasMain,
    likely_main: hasMain || /^main$/i.test(stem),
    header_only: isHeader && !hasPairedSource,
  };
}

const repo = resolve(getArg("--repo"));
const out = resolve(getArg("--out"));
const filePaths = collectCppPaths(repo);
const relativePaths = new Set(filePaths.map(item => relative(repo, item).replace(/\\/g, "/")));
const result = {};

for (const filePath of filePaths) {
  const raw = readFileSync(filePath, "utf8");
  const source = stripComments(raw);
  const rel = relative(repo, filePath).replace(/\\/g, "/");
  const includes = parseIncludes(source);
  const functions = parseFunctions(source);
  const classes = parseClasses(source);
  const calls = parseCalls(source);
  const http_calls = parseHttpCalls(source);
  const { events, config } = parseEventsAndConfig(source);
  const detections = detectFileSignals(rel, source, relativePaths);

  if (
    includes.length
    || functions.length
    || classes.length
    || calls.length
    || http_calls.length
    || events.publishes.length
    || events.subscribes.length
    || config.config_keys.length
    || Object.values(detections).some(Boolean)
  ) {
    result[rel] = {
      language: "cpp",
      imports: includes,
      exports: [],
      functions,
      classes,
      calls: calls.slice(0, 120),
      routes: [],
      http_calls,
      events,
      config,
      detections,
    };
  }
}

ensureDirSync(dirname(out));
writeJsonSync(out, result, { spaces: 2 });
