"use strict";

import { execa } from "execa";
import fsExtra from "fs-extra";
const { existsSync, mkdtemp, ensureDir, readJson, writeJson } = fsExtra;
import { tmpdir } from "node:os";
import { join, resolve, dirname, relative, isAbsolute, sep } from "node:path";
import { realpathSync } from "node:fs";
import { spawnSync } from "node:child_process";
import simpleGit from "simple-git";
import { normalizeArchitectureFacts } from "../core/architecture-facts.js";
import { resolveCsharpTool, getRuntimeIdentifier } from "../core/csharp-analyzer-runtime.js";
import { generateGraph } from "../core/graph/generate-graph.js";
import { getCurrentCommit, getWorktreeStatus } from "../core/repo-state.js";
import { captureAnalysisSubject, sameAnalysisSubject } from "../core/analysis-subject.js";
import { finalizeManifestAccounting } from "../core/context/manifest-accounting.js";
import { analyzerIdentity, sameAnalyzerIdentity } from "../core/analyzer-identity.js";
import { acquireAnalysisLock, publishJson, contentDigest, finishParallel } from "../core/analysis-snapshot.js";

import { fileURLToPath } from "node:url";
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
    } catch {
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
  return async (command, args, extra={}) => execa(command, args, { stdio, ...extra });
}

function commandExists(command, args = ["--version"]) {
  try {
    const result = spawnSync(command, args, { stdio: "ignore" });
    return result.status === 0;
  } catch {
    return false;
  }
}

function resolvePythonRuntime() {
  const candidates = process.platform === "win32"
    ? [
        { command: "py", args: ["-3"] },
        { command: "python", args: [] },
      ]
    : [
        { command: "python3", args: [] },
        { command: "python", args: [] },
      ];

  for (const candidate of candidates) {
    if (commandExists(candidate.command)) {
      return candidate;
    }
  }

  return null;
}

async function runLanguageAstSteps({
  resolvedRepo,
  artifactPaths,
  run,
  log,
  hasCsharp,
  hasScript,
  hasPython,
  hasCpp,
  pythonRuntime,
  semanticCsharp,
}) {
  const astTasks = [];

  if (hasCsharp) {
    astTasks.push(
      runStep("C# AST", async () => {
        const tool = resolveCsharpTool();
        await run(tool.command, [
          ...tool.args,
          "--repo",
          resolvedRepo,
          "--out",
          artifactPaths.csharpAst,
          ...(semanticCsharp ? ["--semantic"] : []),
        ]);
      }, log)
    );
  } else {
    log("-> C# AST skipped (no .cs files)");
    astTasks.push(writeJson(artifactPaths.csharpAst, {}));
  }

  if (hasScript) {
    astTasks.push(
      runStep("TS AST", async () => {
        await run("node", [
          join(ROOT_DIR, "tools", "ast-ts", "index.js"),
          "--repo",
          resolvedRepo,
          "--out",
          artifactPaths.tsAst,
        ]);
      }, log)
    );
  } else {
    log("-> TS AST skipped (no .js/.jsx/.ts/.tsx files)");
    astTasks.push(writeJson(artifactPaths.tsAst, {}));
  }

  if (hasPython && pythonRuntime) {
    astTasks.push(
      runStep("Python AST", async () => {
        await run(pythonRuntime.command, [
          ...pythonRuntime.args,
          join(ROOT_DIR, "tools", "ast-python", "index.py"),
          "--repo",
          resolvedRepo,
          "--out",
          artifactPaths.pythonAst,
        ]);
      }, log)
    );
  } else {
    if (hasPython) {
      log("-> Python AST skipped (python runtime unavailable)");
    } else {
      log("-> Python AST skipped (no .py files)");
    }
    astTasks.push(writeJson(artifactPaths.pythonAst, {}));
  }

  if (hasCpp) {
    astTasks.push(
      runStep("C++ AST", async () => {
        await run("node", [
          join(ROOT_DIR, "tools", "ast-cpp", "index.js"),
          "--repo",
          resolvedRepo,
          "--out",
          artifactPaths.cppAst,
        ]);
      }, log)
    );
  } else {
    log("-> C++ AST skipped (no C/C++ source files)");
    astTasks.push(writeJson(artifactPaths.cppAst, {}));
  }

  await finishParallel(astTasks);
}

async function analyzeRepo(repoPath, outDir, options = {}) {
  if(options.msbuildProject && (!options.trustMsbuild || options.semanticCsharp || isRemoteRepo(repoPath)))throw Error("MSBuild mode requires an explicit trusted local project and cannot be combined with source-only mode");
  const resolvedRepo = await resolveRepoPath(repoPath);
  let msbuildProject=null;
  if(options.msbuildProject){
    const root=realpathSync.native(resolvedRepo);msbuildProject=realpathSync.native(resolve(root,options.msbuildProject));
    const rel=relative(root,msbuildProject);
    if(!rel||rel===".."||rel.startsWith(".."+sep)||isAbsolute(rel)||!/\.(csproj|sln)$/i.test(rel))throw Error("MSBuild entry must be an in-repository .csproj or .sln");
  }
  const out = resolve(outDir);
  const log = options.log || (() => { });
  const stdio = options.stdio || "inherit";
  const run = createRunner(stdio);
  const skipRepomix = options.skipRepomix !== false;
  const sourceCommit = getCurrentCommit(resolvedRepo) || "unknown";
  const sourceStatus = getWorktreeStatus(resolvedRepo);
  const analyzer = analyzerIdentity();

  await ensureDir(out);
  const publication = acquireAnalysisLock(out);

  try {
    const sourceSubject = sourceStatus === "dirty" ? captureAnalysisSubject(resolvedRepo) : null;
    let graphIntrinsicDirty = false;
    let workspaceCoverage=null;
    const repomixConfig = join(ROOT_DIR, "repomix.config.json");
    const artifactPaths = {
      manifest: join(out, "manifest.json"),
      repomixFull: join(out, "repo-full.xml"),
      repomixCompressed: join(out, "repo-compressed.xml"),
      csharpAst: join(out, "repo_signatures_csharp.json"),
      csharpWorkspace: join(out,"repo_csharp_workspace.json"),
      tsAst: join(out, "repo_signatures_ts.json"),
      pythonAst: join(out, "repo_signatures_python.json"),
      cppAst: join(out, "repo_signatures_cpp.json"),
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
    // Partial artifacts have no verified input fingerprint. Always rebuild.
    await fsExtra.remove(artifactPaths.manifest);
    await fsExtra.remove(artifactPaths.graphManifest);

    if (skipRepomix) {
      log("-> RepoMix full skipped (--skip-repomix)");
      await writeSkippedRepomixArtifact(artifactPaths.repomixFull, resolvedRepo, "full");
      log("-> RepoMix compressed skipped (--skip-repomix)");
      await writeSkippedRepomixArtifact(artifactPaths.repomixCompressed, resolvedRepo, "compressed");
    } else {
      // RepoMix full and compressed are independent — run in parallel.
      await finishParallel([
        runStep("RepoMix full", async () => {
          await run("repomix", [
            resolvedRepo,
            "--config",
            repomixConfig,
            "--output",
            artifactPaths.repomixFull
          ]);
        }, log),

        runStep("RepoMix compressed", async () => {
          await run("repomix", [
            resolvedRepo,
            "--config",
            repomixConfig,
            "--compress",
            "--output",
            artifactPaths.repomixCompressed
          ]);
        }, log),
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

    const hasPython = (await import("glob")).glob.sync("**/*.py", {
      cwd: resolvedRepo,
      ignore: ["**/.venv/**", "**/venv/**", "**/build/**", "**/dist/**", "**/tests/**", "**/test/**"]
    }).length > 0;

    const hasCpp = (await import("glob")).glob.sync("**/*.{cpp,cc,cxx,h,hpp,hh,hxx}", {
      cwd: resolvedRepo,
      ignore: ["**/node_modules/**", "**/dist/**", "**/build/**"]
    }).length > 0;

    const pythonRuntime = resolvePythonRuntime();

    await runLanguageAstSteps({
      resolvedRepo,
      artifactPaths,
      run,
      log,
      hasCsharp,
      hasScript,
      hasPython,
      hasCpp,
      pythonRuntime,
      semanticCsharp:options.semanticCsharp === true,
    });

    if(msbuildProject){
      await runStep("Trusted MSBuild workspace (explicit opt-in; target build logic may execute)",async()=>{
        await fsExtra.remove(artifactPaths.csharpWorkspace);
        const worker=join(ROOT_DIR,"tools","ast-csharp-workspace","Cortex.Workspace.csproj");
        await run("dotnet",["run","--project",worker,"--configuration","Release","--","--repo",realpathSync.native(resolvedRepo),"--project",msbuildProject,"--out",artifactPaths.csharpWorkspace],{timeout:300000});
        const report=await readJson(artifactPaths.csharpWorkspace);
        if(report.mode!=="msbuild-workspace-v1"||!report.coverage?.projectsLoaded||!Object.keys(report.files||{}).length)throw Error("MSBuild workspace produced no usable analysis");
        const syntax=await readJson(artifactPaths.csharpAst);
        for(const [file,semantic] of Object.entries(report.files)){
          if(file.startsWith("../")||isAbsolute(file)||semantic.mode!=="msbuild-workspace-v1")throw Error("Invalid workspace source record");
          syntax[file]={...(syntax[file]||{namespace:null,types:[]}),semantic};
        }
        workspaceCoverage=report.coverage;
        await writeJson(artifactPaths.csharpAst,syntax);
      },log);
    }

    await runStep("Merge signatures", async () => {
      await run("node", [
        join(ROOT_DIR, "tools", "merge-signatures", "index.js"),
        "--csharp",
        artifactPaths.csharpAst,
        "--ts",
        artifactPaths.tsAst,
        "--python",
        artifactPaths.pythonAst,
        "--cpp",
        artifactPaths.cppAst,
        "--out",
        artifactPaths.mergedAst
      ]);
    }, log);

    await runStep("Facts", async () => {
      await run("node", [
        join(ROOT_DIR, "tools", "facts", "index.js"),
        "--repo",
        resolvedRepo,
        "--signatures",
        artifactPaths.mergedAst,
        "--out",
        artifactPaths.facts
      ]);
    }, log);

    // Entrypoints, Relations, and Semantic index all depend on Facts but are independent of each other.
    await finishParallel([
      runStep("Entrypoints", async () => {
        await run("node", [
          join(ROOT_DIR, "tools", "entrypoints", "index.js"),
          "--facts",
          artifactPaths.facts,
          "--out",
          artifactPaths.entrypoints
        ]);
      }, log),

      runStep("Relations", async () => {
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
      }, log),

      runStep("Semantic index", async () => {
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
      }, log),
    ]);

    await runStep("Graph", async () => {
      const signatures = await readJson(artifactPaths.mergedAst);
      if(options.semanticCsharp===true&&hasCsharp&&!Object.values(signatures.csharp||{}).some(s=>s.semantic?.mode==="source-only-v1"))throw Error("Semantic C# output missing; rebuild the Cortex native analyzer and retry");
      const facts = await readJson(artifactPaths.facts);
      const relations = await readJson(artifactPaths.relations);
      const architectureFacts = normalizeArchitectureFacts({ facts, relations });
      const graph = generateGraph({ repoRoot: resolvedRepo, signatures, facts, relations, architectureFacts });
      graphIntrinsicDirty = graph.dirty === true;
      const graphDir = join(out, "graph");

      await ensureDir(graphDir);
      await writeJson(artifactPaths.graphFacts, architectureFacts, { spaces: 2 });
      await writeJson(artifactPaths.graphNodes, graph.nodes);
      await writeJson(artifactPaths.graphEdges, graph.edges);
      await writeJson(artifactPaths.graphIndexes, graph.indexes);
      publishJson(artifactPaths.graphManifest, {
        generationId: publication.generationId,
        analyzer,
        artifactDigests: {nodes:contentDigest(graph.nodes),edges:contentDigest(graph.edges),indexes:contentDigest(graph.indexes)},
        version: graph.version,
        commit: graph.commit,
        generatedAtUtc: graph.generatedAtUtc,
        dirty: graph.dirty || sourceStatus === "dirty" || getWorktreeStatus(resolvedRepo) === "dirty" || sourceCommit !== (getCurrentCommit(resolvedRepo) || "unknown"),
        dirtyNodes: graph.dirtyNodes,
        coverage: {...graph.coverage,...(workspaceCoverage?{csharpWorkspace:workspaceCoverage}:{})},
      });
    }, log);

    // Graph and Architecture can run in parallel — Architecture depends on Relations/Entrypoints/SemanticIndex
    // (all already done above), not on the Graph step itself.
    await runStep("Architecture", async () => {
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
    }, log);

    await runStep("Manifest", async () => {
      await run("node", [
        join(ROOT_DIR, "tools", "manifest", "index.js"),
        "--repo",
        resolvedRepo,
        "--outDir",
        out,
        "--out",
        artifactPaths.manifest,
        "--source-commit", sourceCommit,
        "--source-status", sourceStatus,
        "--generation-id", publication.generationId,
        ...(skipRepomix ? ["--skip-repomix"] : [])
      ]);
    }, log);

    // Publish analyzer provenance in both manifests under the existing lock.
    // The pinned Git revision identifies the analyzer source, not a signed
    // attestation of the native executable or external build dependencies.
    if(!sameAnalyzerIdentity(analyzer,analyzerIdentity()))throw Error("Analyzer revision changed during analysis");
    const manifest = await readJson(artifactPaths.manifest);
    const graphManifest = await readJson(artifactPaths.graphManifest);
    if(manifest.generationId!==publication.generationId||graphManifest.generationId!==publication.generationId)throw Error("Analysis generation changed");
    manifest.analyzer=analyzer;
    manifest.analysisOptions={semanticCsharp:options.semanticCsharp===true||Boolean(msbuildProject),csharpMode:msbuildProject?"msbuild-workspace-v1":options.semanticCsharp===true?"source-only-v1":"syntax",workspaceEntry:msbuildProject?relative(resolvedRepo,msbuildProject).split(sep).join("/"):null,repomix:!skipRepomix};
    if (sourceSubject?.status === "bound" &&
        sourceSubject.head === sourceCommit &&
        sameAnalysisSubject(sourceSubject, captureAnalysisSubject(resolvedRepo)) &&
        manifest.commit === sourceCommit && graphManifest.commit === sourceCommit) {
      manifest.sourceSubject = sourceSubject;
      manifest.worktreeStatus = "dirty";
      graphManifest.sourceSubject = sourceSubject;
      graphManifest.dirty = graphIntrinsicDirty;
    }
    publishJson(artifactPaths.graphManifest, graphManifest);
    publishJson(artifactPaths.manifest, finalizeManifestAccounting(manifest));
  } catch (err) {
    await fsExtra.remove(join(out,"manifest.json"));
    await fsExtra.remove(join(out,"graph","manifest.json"));
    throw new Error(err.shortMessage || err.message);
  } finally {
    publication.release();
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
