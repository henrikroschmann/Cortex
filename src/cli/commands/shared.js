export function generateMarkdown(result, repoPath) {
  const lines = [
    `# Context Tier Extraction`,
    ``,
    `**Repository:** ${repoPath}`,
    `**Task:** ${result.task}`,
    `**Selected Tier:** ${result.selectedTier}`,
    `**Estimated Tokens:** ${result.estimatedTokens.toLocaleString()}`,
    ``,
    `## Tier Definition`,
    ``,
    result.tierDefinition?.description || "No description available.",
    ``,
    `## Artifacts`,
    ``,
    `| Artifact | Estimated Tokens |`,
    `|----------|------------------|`,
  ];

  for (const artifact of result.artifacts) {
    lines.push(`| ${artifact.key} | ${artifact.estimatedTokens.toLocaleString()} |`);
  }

  lines.push("");
  lines.push("## Usage Guidance");
  lines.push("");

  const tier = result.selectedTier;
  if (tier === "tier-1-orient") {
    lines.push("Use this tier for **orientation** tasks: understanding what exists, finding files, exploring structure.");
  } else if (tier === "tier-2-navigate") {
    lines.push("Use this tier for **navigation** tasks: locating specific code, understanding relationships, tracing flows.");
  } else if (tier === "tier-3-implement") {
    lines.push("Use this tier for **implementation** tasks: adding features, fixing bugs, refactoring.");
  } else if (tier === "tier-4-review") {
    lines.push("Use this tier for **review** tasks: code review, auditing, validation.");
  } else if (tier === "tier-5-full") {
    lines.push("Use this tier for **full analysis** tasks: debugging, impact analysis, cross-cutting concerns.");
  }

  return lines.join("\n");
}
