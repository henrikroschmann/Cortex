import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildIndexes } from "../../../src/core/graph/build-indexes.js";
import { createProgram } from "../../../src/cli.mjs";
import { createUiApp, startUiServer } from "../../../src/core/ui/server.js";

async function writeJson(path, value) {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}

async function makeRepo() {
  const root = await mkdtemp(join(tmpdir(), "cortex-ui-"));
  const cortexDir = join(root, ".cortex");
  const graphDir = join(cortexDir, "graph");
  await mkdir(graphDir, { recursive: true });

  const nodes = [
    { id: "file:src/api/tasks.ts", type: "file", file: "src/api/tasks.ts", name: "src/api/tasks.ts" },
    { id: "symbol:completeTask", type: "symbol", name: "completeTask", file: "src/api/tasks.ts", semantic: { role: "service", confidence: 0.9 } },
    { id: "event:TaskCompleted", type: "event", name: "TaskCompleted", semantic: { role: "event", confidence: 1 } },
  ];
  const edges = [
    { id: "edge:contains", type: "contains", from: "file:src/api/tasks.ts", to: "symbol:completeTask", confidence: 1 },
    { id: "edge:publishes", type: "publishes", from: "symbol:completeTask", to: "event:TaskCompleted", confidence: 0.95, flags: { async: true, crossBoundary: true } },
  ];

  await writeJson(join(graphDir, "nodes.json"), nodes);
  await writeJson(join(graphDir, "edges.json"), edges);
  await writeJson(join(graphDir, "indexes.json"), buildIndexes(nodes, edges));
  await writeJson(join(graphDir, "manifest.json"), {
    version: "graph-v1",
    commit: "unknown",
    generatedAtUtc: "2026-05-03T10:00:00.000Z",
    dirty: false,
    dirtyNodes: [],
  });
  await writeJson(join(cortexDir, "manifest.json"), {
    generatedAtUtc: "2026-05-03T10:00:00.000Z",
    artifacts: {},
  });
  await writeJson(join(cortexDir, "repo_facts.json"), {
    generatedAtUtc: "2026-05-03T10:00:00.000Z",
    facts: [
      { file: "src/api/tasks.ts", kind: "entrypoint", name: "tasks", confidence: 0.9 },
      { file: "src/api/tasks.ts", kind: "event-publisher", name: "TaskCompleted", confidence: 0.9 },
    ],
  });
  await writeJson(join(cortexDir, "repo_entrypoints.json"), {
    generatedAtUtc: "2026-05-03T10:00:00.000Z",
    entrypoints: [
      { file: "src/api/tasks.ts", kind: "entrypoint", name: "tasks", confidence: 0.9 },
    ],
  });
  await writeFile(join(cortexDir, "repo_architecture.md"), "# Architecture\n\nTask API publishes completion events.\n");

  return { root, graphDir };
}

async function withServer(repo, fn) {
  const app = createUiApp({ repoPath: repo.root, graphDir: repo.graphDir });
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test("UI server serves dashboard HTML", async () => {
  const repo = await makeRepo();
  try {
    await withServer(repo, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/`);
      const text = await response.text();
      assert.equal(response.status, 200);
      assert.match(text, /Cortex Dashboard/);
    });
  } finally {
    await rm(repo.root, { recursive: true, force: true });
  }
});

test("summary endpoint returns graph and artifact insights", async () => {
  const repo = await makeRepo();
  try {
    await withServer(repo, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/summary`);
      const summary = await response.json();
      assert.equal(response.status, 200);
      assert.equal(summary.counts.nodes, 3);
      assert.equal(summary.counts.edges, 2);
      assert.equal(summary.counts.facts, 2);
      assert.equal(summary.counts.entrypoints, 1);
      assert.equal(summary.counts.factKinds.entrypoint, 1);
      assert.match(summary.architecture, /Task API/);
    });
  } finally {
    await rm(repo.root, { recursive: true, force: true });
  }
});

test("graph endpoint filters and caps payloads", async () => {
  const repo = await makeRepo();
  try {
    await withServer(repo, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/graph?q=complete&type=symbol&limit=1`);
      const graph = await response.json();
      assert.equal(response.status, 200);
      assert.equal(graph.returned.nodes, 1);
      assert.equal(graph.nodes[0].id, "symbol:completeTask");
      assert.equal(graph.filters.limit, 1);
    });
  } finally {
    await rm(repo.root, { recursive: true, force: true });
  }
});

test("node endpoint returns details for URL-encoded ids", async () => {
  const repo = await makeRepo();
  try {
    await withServer(repo, async (baseUrl) => {
      const id = encodeURIComponent("file:src/api/tasks.ts");
      const response = await fetch(`${baseUrl}/api/node/${id}`);
      const details = await response.json();
      assert.equal(response.status, 200);
      assert.equal(details.node.id, "file:src/api/tasks.ts");
      assert.equal(details.outgoing[0].type, "contains");
    });
  } finally {
    await rm(repo.root, { recursive: true, force: true });
  }
});

test("trace endpoint returns trace-impact output", async () => {
  const repo = await makeRepo();
  try {
    await withServer(repo, async (baseUrl) => {
      const symbol = encodeURIComponent("symbol:completeTask");
      const response = await fetch(`${baseUrl}/api/trace?symbol=${symbol}&direction=both&maxDepth=2`);
      const trace = await response.json();
      assert.equal(response.status, 200);
      assert.equal(trace.errors.length, 0);
      assert.ok(trace.directImpact.some(item => item.nodeId === "event:TaskCompleted"));
    });
  } finally {
    await rm(repo.root, { recursive: true, force: true });
  }
});

test("UI server rejects graph paths outside selected .cortex directory", async () => {
  const repo = await makeRepo();
  try {
    assert.throws(() => {
      createUiApp({ repoPath: repo.root, graphDir: join(repo.root, "..", "outside") });
    }, /graph directory must stay inside/);
  } finally {
    await rm(repo.root, { recursive: true, force: true });
  }
});

test("cortex ui help exposes CLI options", () => {
  const command = createProgram().commands.find(item => item.name() === "ui");
  const help = command.helpInformation();

  assert.match(help, /Serve a local read-only dashboard/);
  assert.match(help, /--graph <dir>/);
  assert.match(help, /--host <host>/);
  assert.match(help, /--port <port>/);
  assert.match(help, /--no-open/);
});

test("startUiServer starts on requested port and uses repo graph path", async () => {
  const repo = await makeRepo();
  let started;
  try {
    started = await startUiServer({
      repoPath: repo.root,
      graphDir: repo.graphDir,
      host: "127.0.0.1",
      port: 0,
      open: false,
    });

    assert.match(started.url, /^http:\/\/127\.0\.0\.1:\d+\//);
    assert.equal(started.repoPath, repo.root);
    assert.equal(started.graphDir, repo.graphDir);

    const response = await fetch(`${started.url}api/summary`);
    assert.equal(response.status, 200);
  } finally {
    if (started?.server) {
      await new Promise(resolve => started.server.close(resolve));
    }
    await rm(repo.root, { recursive: true, force: true });
  }
});

test("summary handles missing optional artifacts", async () => {
  const root = await mkdtemp(join(tmpdir(), "cortex-ui-min-"));
  const graphDir = join(root, ".cortex", "graph");
  await mkdir(graphDir, { recursive: true });
  await writeJson(join(graphDir, "nodes.json"), []);
  await writeJson(join(graphDir, "edges.json"), []);
  await writeJson(join(graphDir, "indexes.json"), buildIndexes([], []));
  await writeJson(join(graphDir, "manifest.json"), { version: "graph-v1", dirty: false, dirtyNodes: [] });

  try {
    await withServer({ root, graphDir }, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/summary`);
      const summary = await response.json();
      assert.equal(response.status, 200);
      assert.equal(summary.counts.nodes, 0);
      assert.equal(summary.counts.facts, 0);
      assert.equal(summary.entrypoints.length, 0);
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
