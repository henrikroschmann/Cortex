"use strict";

import { existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

function normalizePath(value) {
  return String(value || "").replaceAll("\\", "/");
}

function listKnownFiles({ signatures, facts, semanticIndex }) {
  return [...new Set([
    ...Object.keys(signatures?.typescript || {}),
    ...Object.keys(signatures?.csharp || {}),
    ...Object.keys(signatures?.python || {}),
    ...Object.keys(signatures?.cpp || {}),
    ...Object.keys(facts?.byFile || {}),
    ...Object.keys(semanticIndex || {}),
  ].map(normalizePath).filter(Boolean))];
}

function collectSymbolEntries(signatures = {}) {
  const symbols = [];

  for (const [file, tsSig] of Object.entries(signatures.typescript || {})) {
    for (const entry of tsSig.functions || []) {
      symbols.push({ file: normalizePath(file), name: entry.name, kind: "function", language: "typescript" });
    }
    for (const entry of tsSig.classes || []) {
      symbols.push({ file: normalizePath(file), name: entry.name, kind: "class", language: "typescript" });
    }
    for (const entry of tsSig.components || []) {
      symbols.push({ file: normalizePath(file), name: entry, kind: "component", language: "typescript" });
    }
    for (const entry of tsSig.hooks || []) {
      symbols.push({ file: normalizePath(file), name: entry, kind: "hook", language: "typescript" });
    }
  }

  for (const [file, csharpSig] of Object.entries(signatures.csharp || {})) {
    for (const entry of csharpSig.types || []) {
      symbols.push({ file: normalizePath(file), name: entry.name, kind: "type", language: "csharp" });
      for (const method of entry.methods || []) {
        symbols.push({ file: normalizePath(file), name: method.name, kind: "method", language: "csharp" });
      }
    }
  }

  for (const [file, pythonSig] of Object.entries(signatures.python || {})) {
    for (const entry of pythonSig.functions || []) {
      symbols.push({ file: normalizePath(file), name: entry.name, kind: entry.is_method ? "method" : "function", language: "python" });
    }
    for (const entry of pythonSig.classes || []) {
      symbols.push({ file: normalizePath(file), name: entry.name, kind: "class", language: "python" });
    }
  }

  for (const [file, cppSig] of Object.entries(signatures.cpp || {})) {
    for (const entry of cppSig.functions || []) {
      symbols.push({ file: normalizePath(file), name: entry.name, kind: entry.is_method ? "method" : "function", language: "cpp" });
    }
    for (const entry of cppSig.classes || []) {
      symbols.push({ file: normalizePath(file), name: entry.name, kind: "class", language: "cpp" });
    }
  }

  return symbols.filter(symbol => symbol.name);
}

function recentTouchCounts(repoPath) {
  try {
    const result = spawnSync("git", ["-C", repoPath, "log", "--name-only", "--pretty=format:", "-n", "200"], { encoding: "utf8" });
    if (result.status !== 0) return {};

    const counts = {};
    for (const line of result.stdout.split(/\r?\n/)) {
      const trimmed = normalizePath(line.trim());
      if (!trimmed) continue;
      counts[trimmed] = (counts[trimmed] || 0) + 1;
    }
    return counts;
  } catch {
    return {};
  }
}

function buildTestAdjacencyIndex(files) {
  const fileSet = new Set(files);
  const index = {};

  for (const file of files) {
    const parsed = path.posix.parse(file);
    const stem = parsed.name.replace(/(\.test|\.spec)$/, "");
    const candidates = [
      `${parsed.dir}/${stem}.test${parsed.ext}`,
      `${parsed.dir}/${stem}.spec${parsed.ext}`,
      `${parsed.dir}/__tests__/${stem}${parsed.ext}`,
      `${parsed.dir}/tests/${stem}${parsed.ext}`,
    ].map(candidate => candidate.replace(/^\//, ""));
    index[file] = candidates.some(candidate => fileSet.has(candidate));
  }

  return index;
}

function buildRelationDegree(relations) {
  const degree = {};
  const edges = [];

  for (const relation of relations?.relations || []) {
    const from = normalizePath(relation.from);
    const to = normalizePath(relation.to);
    if (!from || !to) continue;

    degree[from] = (degree[from] || 0) + 1;
    degree[to] = (degree[to] || 0) + 1;
    edges.push({
      from,
      to,
      type: relation.type,
      confidence: relation.confidence ?? null,
    });
  }

  return { degree, edges };
}

function scoreFile({
  file,
  fileSymbols,
  entrypointKinds,
  semanticTags,
  degree,
  recentTouches,
  hasTestAdjacency,
}) {
  return (
    fileSymbols.length * 3
    + entrypointKinds.length * 5
    + semanticTags.length * 1.5
    + (degree[file] || 0) * 2
    + (recentTouches[file] || 0) * 0.75
    + (hasTestAdjacency ? 1.5 : 0)
  );
}

function symbolKindWeight(kind) {
  return ({
    class: 3,
    type: 3,
    method: 1.5,
    function: 2,
    component: 2,
    hook: 2,
  })[kind] || 1;
}

function toCompactMarkdown(fileRankings, symbolRankings) {
  const lines = [
    "# Repo Map",
    "",
    "## Top Files",
  ];

  for (const item of fileRankings.slice(0, 12)) {
    lines.push(`- ${item.path} (${item.score.toFixed(2)})`);
  }

  lines.push("", "## Top Symbols");
  for (const item of symbolRankings.slice(0, 24)) {
    lines.push(`- ${item.name} [${item.kind}] - ${item.file} (${item.score.toFixed(2)})`);
  }

  return lines.join("\n") + "\n";
}

function buildRepoMap({
  repoPath,
  signatures = {},
  facts = {},
  relations = {},
  entrypoints = {},
  semanticIndex = {},
} = {}) {
  const files = listKnownFiles({ signatures, facts, semanticIndex });
  const symbols = collectSymbolEntries(signatures);
  const recentTouches = existsSync(repoPath) ? recentTouchCounts(repoPath) : {};
  const testAdjacency = buildTestAdjacencyIndex(files);
  const { degree, edges } = buildRelationDegree(relations);
  const entrypointsByFile = (entrypoints.entrypoints || []).reduce((acc, entry) => {
    const file = normalizePath(entry.file);
    acc[file] = acc[file] || [];
    acc[file].push(entry.kind);
    return acc;
  }, {});

  const symbolRankings = symbols.map(symbol => {
    const fileDegree = degree[symbol.file] || 0;
    const recentScore = recentTouches[symbol.file] || 0;
    const score = symbolKindWeight(symbol.kind) + fileDegree * 0.6 + recentScore * 0.25;
    return {
      ...symbol,
      score,
    };
  }).sort((left, right) => right.score - left.score || left.file.localeCompare(right.file));

  const fileRankings = files.map(file => {
    const fileSymbols = symbols.filter(symbol => symbol.file === file);
    const semanticTags = semanticIndex[file] || [];
    const entrypointKinds = entrypointsByFile[file] || [];
    return {
      path: file,
      score: scoreFile({
        file,
        fileSymbols,
        entrypointKinds,
        semanticTags,
        degree,
        recentTouches,
        hasTestAdjacency: testAdjacency[file] === true,
      }),
      signals: {
        symbolCount: fileSymbols.length,
        relationDegree: degree[file] || 0,
        entrypointCount: entrypointKinds.length,
        semanticTags,
        recentTouches: recentTouches[file] || 0,
        hasTestAdjacency: testAdjacency[file] === true,
      },
      topSymbols: symbolRankings.filter(symbol => symbol.file === file).slice(0, 5),
    };
  }).sort((left, right) => right.score - left.score || left.path.localeCompare(right.path));

  return {
    repoMap: {
      generatedAtUtc: new Date().toISOString(),
      rankingModel: {
        version: "v1",
        signals: ["symbol centrality", "entrypoint connectivity", "recent touches", "test adjacency"],
      },
      files: fileRankings,
      entrypoints: entrypoints.entrypoints || [],
      symbolCount: symbolRankings.length,
    },
    repoSymbolsRanked: {
      generatedAtUtc: new Date().toISOString(),
      symbols: symbolRankings,
    },
    repoSymbolEdges: {
      generatedAtUtc: new Date().toISOString(),
      edges,
    },
    repoMapCompactMarkdown: toCompactMarkdown(fileRankings, symbolRankings),
  };
}

export {
  buildRepoMap,
};

export default {
  buildRepoMap,
};
