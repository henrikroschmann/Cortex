/**
 * tool-installer.js
 * Auto-installs missing tools required for the Cortex pipeline.
 * Checks for repomix, tree-sitter, and other dependencies.
 */

import { execa } from "execa";
import fsExtra from "fs-extra";
const { existsSync, ensureDirSync, readJsonSync, writeJsonSync } = fsExtra;
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { platform, arch } from "os";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = join(__dirname, "..");
const CACHE_DIR = join(ROOT_DIR, ".cortex", "tool-cache");

const TOOL_CONFIG = {
    repomix: {
        package: "repomix",
        binary: "npx repomix",
        installCmd: ["npm", "install", "-g", "repomix"],
        versionCheck: ["repomix", "--version"],
    },
    "tree-sitter": {
        package: "tree-sitter-cli",
        binary: "npx tree-sitter",
        installCmd: ["npm", "install", "-D", "tree-sitter-cli"],
        versionCheck: ["tree-sitter", "--version"],
    },
};

const PLATFORM_RID = {
    win32: { x64: "win-x64", arm64: "win-arm64" },
    linux: { x64: "linux-x64", arm64: "linux-arm64" },
    darwin: { x64: "osx-x64", arm64: "osx-arm64" },
};

function getPlatformId() {
    const os = platform();
    const architecture = arch();
    const ridMap = PLATFORM_RID[os];
    if (!ridMap) return null;
    return ridMap[architecture] || ridMap.x64 || null;
}

function getCachePath() {
    return join(CACHE_DIR, "tool-state.json");
}

function loadCache() {
    const cachePath = getCachePath();
    if (existsSync(cachePath)) {
        try {
            return readJsonSync(cachePath);
        } catch {
            return {};
        }
    }
    return {};
}

function saveCache(cache) {
    const cachePath = getCachePath();
    ensureDirSync(dirname(cachePath));
    writeJsonSync(cachePath, cache, { spaces: 2 });
}

async function checkTool(toolName) {
    const config = TOOL_CONFIG[toolName];
    if (!config) {
        throw new Error(`Unknown tool: ${toolName}`);
    }

    try {
        await execa(config.binary.split(" ")[0], config.versionCheck.slice(1), {
            stdio: "ignore",
        });
        return true;
    } catch {
        return false;
    }
}

async function installTool(toolName, options = {}) {
    const { log = () => {}, force = false } = options;
    const config = TOOL_CONFIG[toolName];
    if (!config) {
        throw new Error(`Unknown tool: ${toolName}`);
    }

    const cache = loadCache();
    const isInstalled = await checkTool(toolName);

    if (isInstalled && !force) {
        log(`[tool-installer] ${toolName} already installed`);
        return { installed: false, reason: "already installed" };
    }

    log(`[tool-installer] Installing ${toolName}...`);
    
    try {
        await execa(config.installCmd[0], config.installCmd.slice(1), {
            stdio: "inherit",
        });
        
        cache[toolName] = {
            installedAt: new Date().toISOString(),
            platform: getPlatformId(),
        };
        saveCache(cache);
        
        log(`[tool-installer] ${toolName} installed successfully`);
        return { installed: true };
    } catch (err) {
        log(`[tool-installer] Failed to install ${toolName}: ${err.message}`);
        throw err;
    }
}

async function ensureTool(toolName, options = {}) {
    const { log = () => {} } = options;
    const isInstalled = await checkTool(toolName);
    
    if (!isInstalled) {
        log(`[tool-installer] ${toolName} not found, attempting auto-install...`);
        return installTool(toolName, options);
    }
    
    return { installed: false, reason: "already available" };
}

async function ensureRepomix(options = {}) {
    return ensureTool("repomix", options);
}

async function ensureTreeSitter(options = {}) {
    return ensureTool("tree-sitter", options);
}

async function ensureAllTools(options = {}) {
    const results = {};
    
    for (const toolName of Object.keys(TOOL_CONFIG)) {
        results[toolName] = await ensureTool(toolName, options);
    }
    
    return results;
}

function getToolStatus() {
    const cache = loadCache();
    const status = {};
    
    for (const toolName of Object.keys(TOOL_CONFIG)) {
        status[toolName] = {
            cached: !!cache[toolName],
            installed: false,
        };
    }
    
    return status;
}

export {
    ensureTool,
    ensureRepomix,
    ensureTreeSitter,
    ensureAllTools,
    installTool,
    checkTool,
    getToolStatus,
    getPlatformId,
};