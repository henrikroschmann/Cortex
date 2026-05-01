import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { findBestSkill, listSkillDirs } from "../src/core/skill-matcher.js";

function run(command, args) {
  return spawnSync(command, args, {
    encoding: "utf8",
    env: {
      ...process.env,
      npm_config_cache: "/tmp/cortex-npm-cache",
    },
  });
}

function slugForPlaybook(file) {
  return basename(file, ".md")
    .replace(/^cortex-/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function writeJson(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, JSON.stringify(value, null, 2));
}

function makeAnalyzedRepo() {
  const root = mkdtempSync(join(tmpdir(), "cortex-skills-route-"));
  fs.mkdirSync(join(root, ".cortex"), { recursive: true });
  fs.writeFileSync(join(root, ".cortex", "repo_architecture.md"), "# Architecture\n");
  fs.writeFileSync(join(root, ".cortex", "repo_relations.json"), "[]\n");

  writeJson(join(root, ".cortex", "manifest.json"), {
    artifacts: {
      architecture: {
        path: "repo_architecture.md",
        estimatedTokens: 10,
        sizeBytes: 15,
      },
      relations: {
        path: "repo_relations.json",
        estimatedTokens: 5,
        sizeBytes: 3,
      },
    },
    contextTiers: {
      "tier-1-orient": {
        description: "orient",
        estimatedTokens: 10,
        artifacts: ["architecture"],
      },
      "tier-2-navigate": {
        description: "navigate",
        estimatedTokens: 15,
        artifacts: ["architecture", "relations"],
      },
      "tier-3-implement": {
        description: "implement",
        estimatedTokens: 15,
        artifacts: ["architecture", "relations"],
      },
      "tier-4-review": {
        description: "review",
        estimatedTokens: 15,
        artifacts: ["architecture", "relations"],
      },
      "tier-5-full": {
        description: "full",
        estimatedTokens: 15,
        artifacts: ["architecture", "relations"],
      },
    },
    commit: "unknown",
  });

  return root;
}

test("all playbooks have generated Cortex skills", () => {
  const playbooks = fs.readdirSync("docs/playbooks")
    .filter(file => /^cortex-.*\.md$/.test(file))
    .map(slugForPlaybook)
    .sort();
  const skillDirs = listSkillDirs();

  assert.equal(playbooks.length, 36);
  for (const skillId of playbooks) {
    assert.ok(skillDirs.includes(skillId), `${skillId} should be available as a skill`);
    assert.equal(fs.existsSync(join("src", "skills", skillId, "SKILL.md")), true);
  }
});

test("skill matcher routes representative prompts to converted playbook skills", () => {
  assert.equal(findBestSkill("investigate a silent notification bug")?.id, "bug-investigation");
  assert.equal(findBestSkill("map service relationships")?.id, "service-relationship-mapping");
});

test("skills CLI lists, routes, and returns skill context", { skip: !fs.existsSync("node_modules/commander") }, () => {
  const repo = makeAnalyzedRepo();

  const listResult = run("node", ["cli/index.js", "skills", "list"]);
  assert.equal(listResult.status, 0, listResult.stderr);
  const listed = JSON.parse(listResult.stdout);
  assert.ok(listed.skills.some(skill => skill.id === "bug-investigation"));
  assert.ok(listed.skills.some(skill => skill.id === "service-relationship-mapping"));

  const routeResult = run("node", [
    "cli/index.js",
    "skills",
    "route",
    "map service relationships",
    "--repo",
    repo,
    "--mode",
    "plan",
  ]);
  assert.equal(routeResult.status, 0, routeResult.stderr);
  const route = JSON.parse(routeResult.stdout);
  assert.equal(route.mode, "plan");
  assert.equal(route.suggestedSkill.id, "service-relationship-mapping");
  assert.ok(route.tier);
  assert.ok(Array.isArray(route.artifacts));
  assert.equal(route.recommendedNextTool, "get_skill_with_context");

  const getResult = run("node", [
    "cli/index.js",
    "skills",
    "get",
    "bug-investigation",
    "--task",
    "investigate a silent notification bug",
    "--repo",
    repo,
    "--mode",
    "fix",
  ]);
  assert.equal(getResult.status, 0, getResult.stderr);
  const skillContext = JSON.parse(getResult.stdout);
  assert.equal(skillContext.skill.id, "bug-investigation");
  assert.match(skillContext.skill.content, /## Cortex Tool Workflow/);
  assert.equal(skillContext.taskEnvelope.suggestedSkill.id, "bug-investigation");
  assert.ok(Array.isArray(skillContext.selectedArtifacts));
});

test("skills route auto-analyzes stale repositories without requiring repomix", { skip: !fs.existsSync("node_modules/commander") }, () => {
  const repo = mkdtempSync(join(tmpdir(), "cortex-skills-route-stale-"));
  fs.mkdirSync(join(repo, "src"), { recursive: true });
  fs.writeFileSync(join(repo, "src", "service.js"), "export function handle() { return 1; }\n");

  const routeResult = run("node", [
    "cli/index.js",
    "skills",
    "route",
    "identify dead code",
    "--repo",
    repo,
    "--mode",
    "plan",
  ]);

  assert.equal(routeResult.status, 0, routeResult.stderr || routeResult.stdout);
  const route = JSON.parse(routeResult.stdout);
  assert.equal(route.analyzed, true);
  assert.equal(fs.existsSync(join(repo, ".cortex", "repo-full.xml")), true);
  assert.equal(fs.readFileSync(join(repo, ".cortex", "repo-full.xml"), "utf8").includes("cortex-repomix-skipped"), true);
});
