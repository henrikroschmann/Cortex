import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { FileSessionStore } from "../../src/core/session/file-store.js";
import { registerWorkflowTools } from "../../src/mcp-server/tools/workflow-tools.js";

function writeJson(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, JSON.stringify(value, null, 2));
}

function makeRepo() {
  const root = mkdtempSync(join(tmpdir(), "cortex-workflow-tools-"));
  const cortexDir = join(root, ".cortex");
  fs.mkdirSync(cortexDir, { recursive: true });
  fs.writeFileSync(join(cortexDir, "repo_architecture.md"), "# Architecture\n");
  fs.writeFileSync(join(cortexDir, "repo_map.compact.md"), "# Repo Map\n");
  fs.writeFileSync(join(cortexDir, "repo_symbols_ranked.json"), "{\"symbols\":[]}\n");
  fs.writeFileSync(join(cortexDir, "repo_symbol_edges.json"), "{\"edges\":[]}\n");
  fs.writeFileSync(join(cortexDir, "repo_relations.json"), "[]\n");
  fs.mkdirSync(join(cortexDir, "graph"), { recursive: true });
  fs.writeFileSync(join(cortexDir, "graph", "facts.json"), "{\"facts\":[]}\n");
  fs.writeFileSync(join(cortexDir, "repo_signatures_all.json"), "{\"typescript\":{},\"csharp\":{}}\n");
  fs.writeFileSync(join(cortexDir, "repo_index.json"), "{\"files\":[]}\n");
  fs.writeFileSync(join(cortexDir, "repo_facts.json"), "{\"facts\":[]}\n");
  fs.writeFileSync(join(cortexDir, "repo-compressed.xml"), "<compressed />\n");

  writeJson(join(cortexDir, "manifest.json"), {
    artifacts: {
      architecture: { path: "repo_architecture.md", estimatedTokens: 10, sizeBytes: 20 },
      repoMapCompact: { path: "repo_map.compact.md", estimatedTokens: 10, sizeBytes: 20, category: "repo-map", flags: ["budget-friendly"] },
      repoSymbolsRanked: { path: "repo_symbols_ranked.json", estimatedTokens: 10, sizeBytes: 20, category: "repo-map", flags: ["budget-friendly"] },
      repoSymbolEdges: { path: "repo_symbol_edges.json", estimatedTokens: 10, sizeBytes: 20, category: "repo-map", flags: ["structured"] },
      graphFacts: { path: "graph/facts.json", estimatedTokens: 10, sizeBytes: 20, category: "graph", flags: ["structured"] },
      relations: { path: "repo_relations.json", estimatedTokens: 10, sizeBytes: 20, category: "relations", flags: ["structured"] },
      mergedAst: { path: "repo_signatures_all.json", estimatedTokens: 10, sizeBytes: 20, category: "signatures", flags: ["structured"] },
      semanticIndex: { path: "repo_index.json", estimatedTokens: 10, sizeBytes: 20, category: "semantic-index", flags: ["structured"] },
      facts: { path: "repo_facts.json", estimatedTokens: 10, sizeBytes: 20, category: "facts", flags: ["structured"] },
      repomixCompressed: { path: "repo-compressed.xml", estimatedTokens: 1000, sizeBytes: 2000, category: "repomix", flags: ["compressed-pack"] },
    },
    contextTiers: {
      "tier-4-review": {
        artifacts: ["architecture", "repoMapCompact", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations", "mergedAst", "semanticIndex", "facts", "repomixCompressed"],
        estimatedTokens: 1090,
        sizeBytes: 2180,
      },
    },
    commit: "unknown",
  });

  return root;
}

class FakeServer {
  constructor() {
    this.tools = new Map();
  }

  registerTool(name, schema, handler) {
    this.tools.set(name, { schema, handler });
  }
}

test("advance_session execution packet exposes the explicit RepoMix decision", async () => {
  const repo = makeRepo();
  const store = new FileSessionStore(repo);
  const session = await store.createSession({ goal: "review architecture" });
  const server = new FakeServer();
  registerWorkflowTools(server, repo);

  const advanceSession = server.tools.get("advance_session");
  const result = await advanceSession.handler({
    sessionId: session.id,
    task: "review architecture risk surface",
    mode: "plan",
  });

  const packet = JSON.parse(result.content[0].text);
  assert.equal(packet.selectedContextPlan.strategy, "budgeted-repo-map");
  assert.ok(packet.repomixDecision);
  assert.equal(packet.repomixDecision.status, "not_required");
  assert.equal(packet.selectedContextPlan.repomixDecision.status, "not_required");
  assert.equal(packet.routingMetadata.selectedContextStrategy, "budgeted-repo-map");
  assert.ok(packet.routingMetadata.selectedSkillId);
});
