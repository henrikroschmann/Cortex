import path from "node:path";
import { routeTask as coreRouteTask, listSkills as coreListSkills, getSkillWithContext as coreGetSkillWithContext } from "../core/task-orchestrator.js";

export async function routeTask(task, repoPath = ".", mode, options = {}) {
  const resolvedRepo = path.resolve(repoPath);
  
  // Requirement: Reject @workspace: pseudo paths
  if (task.includes("@workspace:")) {
    throw new Error("Cortex MCP tools do not support '@workspace:' pseudo-paths. Please use absolute or relative filesystem paths.");
  }

  return await coreRouteTask(task, mode, resolvedRepo, options);
}

export async function listSkills(repoPath = ".") {
  void repoPath;
  const skills = await coreListSkills();
  return skills.map(skill => ({
    ...skill,
    name: skill.displayName,
    supportTier: skill.support?.tier || null,
    stale: skill.support?.isStale === true,
  }));
}

export async function getSkillWithContext(skillId, repoPath, task, mode) {
  const resolvedRepo = path.resolve(repoPath);
  return await coreGetSkillWithContext({
    skillName: skillId,
    task,
    repoPath: resolvedRepo,
    mode
  });
}
