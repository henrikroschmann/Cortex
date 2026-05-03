#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RID_MAP = {
  win32: { x64: "win-x64", arm64: "win-arm64" },
  linux: { x64: "linux-x64", arm64: "linux-arm64" },
  darwin: { x64: "osx-x64", arm64: "osx-arm64" },
};

const __dirname = dirname(fileURLToPath(import.meta.url));

// Use provided RID or detect from current platform
let rid = process.argv[2];
if (!rid) {
  rid = RID_MAP[process.platform]?.[process.arch];
}

if (!rid) {
  console.error(`Unsupported platform/architecture: ${process.platform}/${process.arch}`);
  console.error("Please provide a target RID as an argument (e.g. win-x64, linux-x64, osx-x64)");
  process.exit(1);
}

const rootDir = join(__dirname, "..", "..");
const projectPath = join(rootDir, "src", "tools", "ast-csharp", "RepoAst.CSharp.csproj");
const outputDir = join(rootDir, "src", "tools", "ast-csharp", "publish", rid);

mkdirSync(outputDir, { recursive: true });

const publishArgs = [
  "publish",
  projectPath,
  "-c",
  "Release",
  "-f",
  "net10.0",
  "-r",
  rid,
  "--self-contained",
  "true",
  "-o",
  outputDir,
];

const result = spawnSync("dotnet", publishArgs, {
  stdio: "inherit",
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status ?? 1);
