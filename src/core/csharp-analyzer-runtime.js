"use strict";

/**
 * csharp-analyzer-runtime.js
 * Resolves the C# AST analyzer binary path or falls back to dotnet run.
 * Only changes when the binary distribution strategy or platform targets change.
 */

import fsExtra from "fs-extra";
const { existsSync } = fsExtra;
import { join, dirname } from "path";
import { fileURLToPath } from "url";
const __dirname = dirname(fileURLToPath(import.meta.url));

const ROOT_DIR      = join(__dirname, "..");
const PUBLISH_DIR   = join(ROOT_DIR, "tools", "ast-csharp", "publish");
const EXECUTABLE    = process.platform === "win32" ? "RepoAst.CSharp.exe" : "RepoAst.CSharp";

const PLATFORM_RID_MAP = {
    win32:  { x64: "win-x64",   arm64: "win-arm64"  },
    linux:  { x64: "linux-x64", arm64: "linux-arm64" },
    darwin: { x64: "osx-x64",   arm64: "osx-arm64"   },
};

/**
 * Return the .NET runtime identifier for the current platform and architecture.
 * Returns null for unsupported platforms.
 * @returns {string|null}
 */
function getRuntimeIdentifier() {
    const archs = PLATFORM_RID_MAP[process.platform];
    if (!archs) return null;
    return archs[process.arch] ?? archs.x64 ?? null;
}

/**
 * Resolve the C# analyzer tool invocation.
 * Prefers a precompiled binary in tools/ast-csharp/publish/{rid}/.
 * Falls back to `dotnet run --project tools/ast-csharp` if no binary is found.
 *
 * @returns {{ command: string, args: string[] }}
 */
function resolveCsharpTool() {
    const rid = getRuntimeIdentifier();
    if (rid) {
        const binaryPath = join(PUBLISH_DIR, rid, EXECUTABLE);
        if (existsSync(binaryPath)) {
            return { command: binaryPath, args: [] };
        }
    }

    return {
        command: "dotnet",
        args:    ["run", "--project", join(ROOT_DIR, "tools", "ast-csharp"), "--"],
    };
}

export {
    getRuntimeIdentifier,
    resolveCsharpTool,
};
