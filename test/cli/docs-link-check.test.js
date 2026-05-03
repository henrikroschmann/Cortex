import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { dirname, join, normalize } from "node:path";

const DOC_ROOTS = ["README.md", "docs", "examples"];
const SKIP_DIRS = new Set(["node_modules", ".git", ".cortex"]);

function walkMarkdown(path, files = []) {
  if (!fs.existsSync(path)) return files;
  const stat = fs.statSync(path);
  if (stat.isFile() && path.endsWith(".md")) {
    files.push(path);
    return files;
  }

  if (!stat.isDirectory()) return files;
  for (const entry of fs.readdirSync(path, { withFileTypes: true })) {
    if (entry.isDirectory() && SKIP_DIRS.has(entry.name)) continue;
    walkMarkdown(join(path, entry.name), files);
  }
  return files;
}

function localMarkdownLinks(file) {
  const text = fs.readFileSync(file, "utf8");
  return [...text.matchAll(/\[[^\]]*]\(([^)]+)\)/g)]
    .map(match => match[1].split("#")[0])
    .filter(Boolean)
    .filter(target => !target.startsWith("#"))
    .filter(target => !/^[a-z][a-z0-9+.-]*:/i.test(target));
}

test("documentation links point at existing local files", () => {
  const files = DOC_ROOTS.flatMap(root => walkMarkdown(root));
  const missing = [];

  for (const file of files) {
    for (const target of localMarkdownLinks(file)) {
      const resolved = normalize(join(dirname(file), decodeURIComponent(target)));
      if (!fs.existsSync(resolved)) {
        missing.push(`${file} -> ${target}`);
      }
    }
  }

  assert.deepEqual(missing, []);
});
