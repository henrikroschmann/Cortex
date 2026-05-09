import { getContextBudget as getCoreContextBudget, loadContext as loadCoreContext } from "../core/context/loader.js";

const MCP_MAX_CONTENT_CHARS = 500_000;

export async function loadContext(tier, repoPath = ".", options = {}) {
  return loadCoreContext(tier, repoPath, {
    ...options,
    maxInlineBytes: MCP_MAX_CONTENT_CHARS,
  });
}

export async function getContextBudget(tier, repoPath = ".", options = {}) {
  return getCoreContextBudget(tier, repoPath, options);
}
