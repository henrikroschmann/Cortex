"use strict";

import { execa } from "execa";
import fsExtra from "fs-extra";
const { existsSync, mkdtemp, ensureDir, readJson, writeJson } = fsExtra;
import { tmpdir } from "os";
import { join, resolve, dirname } from "path";
import simpleGit from "simple-git";
import { normalizeArchitectureFacts } from "../core/architecture-facts.js";
import { resolveCsharpTool, getRuntimeIdentifier } from "../core/csharp-analyzer-runtime.js";
import { generateGraph } from "../core/graph/generate-graph.js";

import { fileURLToPath } from "url";
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = join(__dirname, "..");

async function writeSkippedRepomixArtifact(filePath, repoPath, kind) {
  await fsExtra.writeFile(filePath, [
    "<cortex-repomix-skipped>",
    `  <kind>${kind}</kind>`,
    `  <repo>${repoPath}</repo>`,
    "  <reason>RepoMix generation skipped for test or offline analysis mode.</reason>",
    "</cortex-repomix-skipped>",
    "",
  ].join("\n"));
}

function isRemoteRepo(repoPath) {
  // Match actual remote protocols (http, https, ssh, git) and file:// URLs
  // file:// URLs should be cloned to avoid polluting the original path
  return /^(?:git\+)?(?:https?|ssh|git|file):\/\//i.test(repoPath)
    || /^git@[^:]+:/i.test(repoPath);
}

async function resolveRepoPath(repoPath) {
  if (isRemoteRepo(repoPath)) {
    const tmpDir = await mkdtemp(join(tmpdir(), "cortex-"));
    const isFileUrl = /^file:/i.test(repoPath);
    
    try {
      // Shallow clone (--depth 1) doesn't work reliably with file:// URLs
      // Skip depth flag for file:// URLs since they're local and already small
      const cloneOptions = isFileUrl ? [] : ["--depth", "1"];
      await simpleGit().clone(repoPath, tmpDir, cloneOptions);
    } catch (cloneError) {
      // If clone fails, try without depth limit
      try {
        await simpleGit().clone(repoPath, tmpDir);
      } catch (fullCloneError) {
        throw new Error(`Failed to clone repository: ${fullCloneError.message}`);
      }
    }
    
    // Verify clone produced content before returning
    const files = fsExtra.readdirSync(tmpDir);
    if (files.length === 0) {
      throw new Error(`Clone produced empty directory for ${repoPath}`);
    }
    
    return tmpDir;
  }

  return resolve(repoPath);
}

async function runStep(name, runner, log) {
  log(`-> ${name}`);
  await runner();
}

function createRunner(stdio) {
  return async (command, args) => execa(command, args, { stdio });
}

function hasFile(filePath) {
  return existsSync(filePath);
}

async function runGeneratedStep(name, outputPath, runner, options = {}) {
  const log = options.log || (() => { });
  const resume = options.resume === true;

  if (resume && hasFile(outputPath)) {
    log(`-> ${name} skipped (existing output)`);
    return;
  }

  await runStep(name, runner, log);
}

async function analyzeRepo(repoPath, outDir, options = {}) {
  const resolvedRepo = await resolveRepoPath(repoPath);
  const out = resolve(outDir);
  const log = options.log || (() => { });
  const stdio = options.stdio || "inherit";
  const run = createRunner(stdio);
  const skipRepomix = options.skipRepomix === true;

  await ensureDir(out);

  try {
    const repomixConfig = join(ROOT_DIR, "repomix.config.json");
    const artifactPaths = {
     manifest: join(out, "manifest.json"),
     repomixFull: join(out, "repo-full.xml"),
     repomixCompressed: join(out, "repo-compressed.xml"),
     csharpAst: join(out, "repo_signatures_csharp.json"),
     tsAst: join(out, "repo_signatures_ts.json"),
     pythonAst: join(out, "repo_signatures_python.json"),
     mergedAst: join(out, "repo_signatures_all.json"),
     facts: join(out, "repo_facts.json"),
     entrypoints: join(out, "repo_entrypoints.json"),
     relations: join(out, "repo_relations.json"),
     semanticIndex: join(out, "repo_index.json"),
     architecture: join(out, "repo_architecture.md"),
     graphNodes: join(out, "graph", "nodes.json"),
     graphEdges: join(out, "graph", "edges.json"),
     graphIndexes: join(out, "graph", "indexes.json"),
     graphFacts: join(out, "graph", "facts.json"),
     graphManifest: join(out, "graph", "manifest.json"),
   };
    const resume = !hasFile(artifactPaths.manifest)
      && Object.values(artifactPaths).some(filePath => filePath !== artifactPaths.manifest && hasFile(filePath));

    if (skipRepomix) {
      log("-> RepoMix full skipped (--skip-repomix)");
      await writeSkippedRepomixArtifact(artifactPaths.repomixFull, resolvedRepo, "full");
      log("-> RepoMix compressed skipped (--skip-repomix)");
      await writeSkippedRepomixArtifact(artifactPaths.repomixCompressed, resolvedRepo, "compressed");
    } else {
      // RepoMix full and compressed are independent — run in parallel.
      await Promise.all([
        runGeneratedStep("RepoMix full", artifactPaths.repomixFull, async () => {
          await run("npx", [
            "repomix",
            resolvedRepo,
            "--config",
            repomixConfig,
            "--output",
            artifactPaths.repomixFull
          ]);
        }, { log, resume }),

        runGeneratedStep("RepoMix compressed", artifactPaths.repomixCompressed, async () => {
          await run("npx", [
            "repomix",
            resolvedRepo,
            "--config",
            repomixConfig,
            "--compress",
            "--output",
            artifactPaths.repomixCompressed
          ]);
        }, { log, resume }),
      ]);
    }

    const hasCsharp = (await import("glob")).glob.sync("**/*.cs", {
      cwd: resolvedRepo,
      ignore: ["**/bin/**", "**/obj/**"]
    }).length > 0;

    const hasScript = (await import("glob")).glob.sync("**/*.{js,jsx,ts,tsx}", {
      cwd: resolvedRepo,
      ignore: ["**/node_modules/**", "**/dist/**", "**/build/**"]
    }).length > 0;

    // C# AST and TS AST are independent — run in parallel.
    await Promise.all([
      hasCsharp
        ? runGeneratedStep("C# AST", artifactPaths.csharpAst, async () => {
            const tool = resolveCsharpTool();
            await run(tool.command, [
              ...tool.args,
              "--repo",
              resolvedRepo,
              "--out",
              artifactPaths.csharpAst
            ]);
          }, { log, resume })
        : (log("-> C# AST skipped (no .cs files)"), writeJson(artifactPaths.csharpAst, {})),

      hasScript
        ? runGeneratedStep("TS AST", artifactPaths.tsAst, async () => {
            await run("node", [
              join(ROOT_DIR, "tools", "ast-ts", "index.js"),
              "--repo",
              resolvedRepo,
              "--out",
              artifactPaths.tsAst
            ]);
          }, { log, resume })
        : (log("-> TS AST skipped (no .js/.jsx/.ts/.tsx files)"), writeJson(artifactPaths.tsAst, {})),
    ]);

    await runGeneratedStep("Merge signatures", artifactPaths.mergedAst, async () => {
      await run("node", [
        join(ROOT_DIR, "tools", "merge-signatures", "index.js"),
        "--csharp",
        artifactPaths.csharpAst,
        "--ts",
        artifactPaths.tsAst,
        "--out",
        artifactPaths.mergedAst
      ]);
    }, { log, resume });

    await runGeneratedStep("Facts", artifactPaths.facts, async () => {
      await run("node", [
        join(ROOT_DIR, "tools", "facts", "index.js"),
        "--repo",
        resolvedRepo,
        "--signatures",
        artifactPaths.mergedAst,
        "--out",
        artifactPaths.facts
      ]);
    }, { log, resume });

    // Entrypoints, Relations, and Semantic index all depend on Facts but are independent of each other.
    await Promise.all([
      runGeneratedStep("Entrypoints", artifactPaths.entrypoints, async () => {
        await run("node", [
          join(ROOT_DIR, "tools", "entrypoints", "index.js"),
          "--facts",
          artifactPaths.facts,
          "--out",
          artifactPaths.entrypoints
        ]);
      }, { log, resume }),

      runGeneratedStep("Relations", artifactPaths.relations, async () => {
        await run("node", [
          join(ROOT_DIR, "tools", "relations", "index.js"),
          "--repo",
          resolvedRepo,
          "--signatures",
          artifactPaths.mergedAst,
          "--facts",
          artifactPaths.facts,
          "--out",
          artifactPaths.relations
        ]);
      }, { log, resume }),

      runGeneratedStep("Semantic index", artifactPaths.semanticIndex, async () => {
        await run("node", [
          join(ROOT_DIR, "tools", "semantic-index", "index.js"),
          "--repo",
          resolvedRepo,
          "--signatures",
          artifactPaths.mergedAst,
          "--facts",
          artifactPaths.facts,
          "--out",
          artifactPaths.semanticIndex
        ]);
      }, { log, resume }),
    ]);

    await runGeneratedStep("Graph", artifactPaths.graphManifest, async () => {
      const signatures = await readJson(artifactPaths.mergedAst);
      const facts = await readJson(artifactPaths.facts);
      const relations = await readJson(artifactPaths.relations);
      const architectureFacts = normalizeArchitectureFacts({ facts, relations });
      const graph = generateGraph({ repoRoot: resolvedRepo, signatures, facts, relations, architectureFacts });
      const graphDir = join(out, "graph");

      await ensureDir(graphDir);
      await writeJson(artifactPaths.graphFacts, architectureFacts, { spaces: 2 });
      await writeJson(artifactPaths.graphNodes, graph.nodes);
      await writeJson(artifactPaths.graphEdges, graph.edges);
      await writeJson(artifactPaths.graphIndexes, graph.indexes);
      await writeJson(artifactPaths.graphManifest, {
        version: graph.version,
        commit: graph.commit,
        generatedAtUtc: graph.generatedAtUtc,
        dirty: graph.dirty,
        dirtyNodes: graph.dirtyNodes,
      }, { spaces: 2 });
    }, { log, resume });

    // Graph and Architecture can run in parallel — Architecture depends on Relations/Entrypoints/SemanticIndex
    // (all already done above), not on the Graph step itself.
    await runGeneratedStep("Architecture", artifactPaths.architecture, async () => {
      await run("node", [
        join(ROOT_DIR, "tools", "architecture", "index.js"),
        "--repo",
        resolvedRepo,
        "--index",
        artifactPaths.semanticIndex,
        "--signatures",
        artifactPaths.mergedAst,
        "--facts",
        artifactPaths.facts,
        "--relations",
        artifactPaths.relations,
        "--entrypoints",
        artifactPaths.entrypoints,
        "--out",
        artifactPaths.architecture
      ]);
    }, { log, resume });

    await runGeneratedStep("Manifest", artifactPaths.manifest, async () => {
      await run("node", [
        join(ROOT_DIR, "tools", "manifest", "index.js"),
        "--repo",
        resolvedRepo,
        "--outDir",
        out,
        "--out",
        artifactPaths.manifest
      ]);
    }, { log, resume });
  } catch (err) {
    throw new Error(err.shortMessage || err.message);
  }

  return {
    resolvedRepo,
    out
  };
}

export { analyzeRepo, resolveRepoPath };

export default {
  analyzeRepo,
  resolveRepoPath,
  resolveCsharpTool,
  getRuntimeIdentifier
};
