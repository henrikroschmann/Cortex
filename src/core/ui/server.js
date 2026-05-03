import express from "express";
import fsExtra from "fs-extra";
const { existsSync, readJsonSync, readFileSync, statSync } = fsExtra;
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadGraph } from "../graph/load-graph.js";
import { traceImpact } from "../../tools/trace-impact/index.js";

const DEFAULT_GRAPH_LIMIT = 500;
const MAX_GRAPH_LIMIT = 2000;

const moduleDir = dirname(fileURLToPath(import.meta.url));
const publicDir = join(moduleDir, "public");

function readJsonIfExists(filePath, fallback) {
  return existsSync(filePath) ? readJsonSync(filePath) : fallback;
}

function readTextIfExists(filePath, fallback = "") {
  return existsSync(filePath) ? readFileSync(filePath, "utf8") : fallback;
}

function isInside(parent, child) {
  const rel = relative(resolve(parent), resolve(child));
  return rel === "" || (rel && !rel.startsWith("..") && !rel.includes(".."));
}

function assertInside(parent, child, label) {
  if (!isInside(parent, child)) {
    const err = new Error(`${label} must stay inside ${parent}`);
    err.statusCode = 400;
    throw err;
  }
}

function artifactStats(cortexDir) {
  const known = [
    ["manifest", "manifest.json"],
    ["architecture", "repo_architecture.md"],
    ["facts", "repo_facts.json"],
    ["entrypoints", "repo_entrypoints.json"],
    ["relations", "repo_relations.json"],
    ["semanticIndex", "repo_index.json"],
    ["mergedAst", "repo_signatures_all.json"],
    ["graphNodes", "graph/nodes.json"],
    ["graphEdges", "graph/edges.json"],
    ["graphIndexes", "graph/indexes.json"],
    ["graphManifest", "graph/manifest.json"],
  ];

  return known.map(([key, relPath]) => {
    const absolute = join(cortexDir, relPath);
    if (!existsSync(absolute)) {
      return { key, path: relPath, exists: false, sizeBytes: 0 };
    }
    const stat = statSync(absolute);
    return {
      key,
      path: relPath,
      exists: true,
      sizeBytes: stat.size,
      modifiedAtUtc: stat.mtime.toISOString(),
    };
  });
}

function countBy(items, getKey) {
  const counts = {};
  for (const item of items || []) {
    const key = getKey(item) || "unknown";
    counts[key] = (counts[key] || 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

function nodeMatches(node, query, type, role) {
  if (type && node.type !== type) return false;
  if (role && node.semantic?.role !== role) return false;
  if (!query) return true;

  const haystack = [
    node.id,
    node.name,
    node.file,
    node.location?.file,
    node.semantic?.role,
    ...(node.semantic?.tags || []),
  ].filter(Boolean).join(" ").toLowerCase();

  return haystack.includes(query.toLowerCase());
}

function edgeMatches(edge, visibleNodeIds, edgeType) {
  if (edgeType && edge.type !== edgeType) return false;
  return visibleNodeIds.has(edge.from) && visibleNodeIds.has(edge.to);
}

function parseLimit(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_GRAPH_LIMIT;
  return Math.min(parsed, MAX_GRAPH_LIMIT);
}

function decorateEdge(edge, graph) {
  return {
    ...edge,
    fromNode: graph.indexes?.nodesById?.[edge.from] || null,
    toNode: graph.indexes?.nodesById?.[edge.to] || null,
  };
}

function loadUiArtifacts({ repoRoot, cortexDir, graphDir }) {
  assertInside(repoRoot, cortexDir, ".cortex directory");
  assertInside(cortexDir, graphDir, "graph directory");

  const graph = loadGraph(graphDir, { repoRoot });
  const facts = readJsonIfExists(join(cortexDir, "repo_facts.json"), { facts: [] });
  const entrypoints = readJsonIfExists(join(cortexDir, "repo_entrypoints.json"), { entrypoints: [] });
  const manifest = readJsonIfExists(join(cortexDir, "manifest.json"), {});
  const architecture = readTextIfExists(join(cortexDir, "repo_architecture.md"));

  return { graph, facts, entrypoints, manifest, architecture };
}

function buildSummary(config) {
  const { graph, facts, entrypoints, manifest, architecture } = loadUiArtifacts(config);
  const factList = Array.isArray(facts.facts) ? facts.facts : [];
  const entrypointList = Array.isArray(entrypoints.entrypoints) ? entrypoints.entrypoints : [];
  const validation = graph.validation || { valid: true, errors: [], warnings: [] };

  return {
    repoPath: config.repoRoot,
    cortexDir: config.cortexDir,
    graphDir: config.graphDir,
    generatedAtUtc: graph.lifecycle?.generatedAtUtc || manifest.generatedAtUtc || null,
    lifecycle: graph.lifecycle,
    validation,
    artifacts: artifactStats(config.cortexDir),
    counts: {
      nodes: graph.nodes?.length || 0,
      edges: graph.edges?.length || 0,
      facts: factList.length,
      entrypoints: entrypointList.length,
      nodeTypes: countBy(graph.nodes, node => node.type),
      edgeTypes: countBy(graph.edges, edge => edge.type),
      factKinds: countBy(factList, fact => fact.kind),
      roles: countBy(graph.nodes, node => node.semantic?.role),
    },
    entrypoints: entrypointList.slice(0, 25),
    architecture,
    emptyState: existsSync(config.graphDir) ? null : {
      message: "No Cortex graph artifacts found.",
      command: `cortex analyze ${config.repoRoot} --out ${join(config.repoRoot, ".cortex")} --skip-repomix`,
    },
  };
}

function buildGraphPayload(config, query) {
  const { graph } = loadUiArtifacts(config);
  const limit = parseLimit(query.limit);
  const search = String(query.q || "").trim();
  const type = String(query.type || "").trim();
  const role = String(query.role || "").trim();
  const edgeType = String(query.edgeType || "").trim();

  const nodes = (graph.nodes || [])
    .filter(node => nodeMatches(node, search, type, role))
    .slice(0, limit);
  const visibleNodeIds = new Set(nodes.map(node => node.id));
  const edges = (graph.edges || []).filter(edge => edgeMatches(edge, visibleNodeIds, edgeType));

  return {
    nodes,
    edges,
    total: {
      nodes: graph.nodes?.length || 0,
      edges: graph.edges?.length || 0,
    },
    returned: {
      nodes: nodes.length,
      edges: edges.length,
    },
    capped: nodes.length < (graph.nodes?.filter(node => nodeMatches(node, search, type, role)).length || 0),
    filters: { q: search, type, role, edgeType, limit },
  };
}

function buildNodePayload(config, nodeId) {
  const { graph } = loadUiArtifacts(config);
  const node = graph.indexes?.nodesById?.[nodeId];
  if (!node) {
    const err = new Error("node not found");
    err.statusCode = 404;
    throw err;
  }

  const incoming = (graph.indexes?.incomingByNode?.[nodeId] || []).map(edge => decorateEdge(edge, graph));
  const outgoing = (graph.indexes?.outgoingByNode?.[nodeId] || []).map(edge => decorateEdge(edge, graph));

  return { node, incoming, outgoing };
}

function buildTracePayload(config, query) {
  const symbol = String(query.symbol || "").trim();
  if (!symbol) {
    const err = new Error("symbol query parameter is required");
    err.statusCode = 400;
    throw err;
  }

  const maxDepth = Number.parseInt(query.maxDepth, 10);
  const minConfidence = Number.parseFloat(query.minConfidence);
  const direction = ["forward", "reverse", "both"].includes(query.direction) ? query.direction : "both";
  const { graph } = loadUiArtifacts(config);

  return traceImpact(graph, symbol, {
    direction,
    maxDepth: Number.isFinite(maxDepth) ? maxDepth : 4,
    minConfidence: Number.isFinite(minConfidence) ? minConfidence : 0.1,
  });
}

function handleApiError(res, err) {
  const status = err.statusCode || 500;
  res.status(status).json({
    error: err.message || "internal server error",
    status,
  });
}

export function createUiApp(options = {}) {
  const repoRoot = resolve(options.repoPath || ".");
  const cortexDir = resolve(repoRoot, ".cortex");
  const graphDir = resolve(options.graphDir || join(cortexDir, "graph"));

  assertInside(repoRoot, cortexDir, ".cortex directory");
  assertInside(cortexDir, graphDir, "graph directory");

  const config = { repoRoot, cortexDir, graphDir };
  const app = express();

  app.disable("x-powered-by");

  app.get("/api/summary", (_req, res) => {
    try {
      res.json(buildSummary(config));
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get("/api/graph", (req, res) => {
    try {
      res.json(buildGraphPayload(config, req.query));
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get("/api/node/:id", (req, res) => {
    try {
      res.json(buildNodePayload(config, req.params.id));
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get("/api/trace", (req, res) => {
    try {
      res.json(buildTracePayload(config, req.query));
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.use(express.static(publicDir, {
    extensions: ["html"],
    fallthrough: true,
  }));

  app.use((_req, res) => {
    res.sendFile(join(publicDir, "index.html"));
  });

  app.locals.cortexUi = config;
  return app;
}

function openUrl(url) {
  const command = process.platform === "darwin"
    ? "open"
    : process.platform === "win32"
      ? "cmd"
      : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];

  const child = spawn(command, args, {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
}

export async function startUiServer(options = {}) {
  const host = options.host || "127.0.0.1";
  const parsedPort = Number.parseInt(options.port, 10);
  const port = Number.isFinite(parsedPort) ? parsedPort : 8787;
  const app = createUiApp(options);
  const server = createServer(app);

  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(port, host, () => {
      server.off("error", rejectListen);
      resolveListen();
    });
  });

  const address = server.address();
  const actualPort = typeof address === "object" && address ? address.port : port;
  const url = `http://${host}:${actualPort}/`;

  if (options.open !== false) {
    try {
      openUrl(url);
    } catch {
      // Opening the browser is convenience-only; serving the dashboard is the contract.
    }
  }

  return {
    app,
    server,
    url,
    repoPath: app.locals.cortexUi.repoRoot,
    cortexDir: app.locals.cortexUi.cortexDir,
    graphDir: app.locals.cortexUi.graphDir,
  };
}
