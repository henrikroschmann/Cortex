"use strict";

import { buildTierBudget } from "./budget-profile.js";
import { DEFAULT_CONTEXT_WINDOW_PROFILE, listContextWindowProfiles } from "./runtime-profiles.js";

function buildTokenHotspots(manifest, limit = 10) {
  return Object.entries(manifest?.artifacts || {})
    .map(([key, artifact]) => ({
      key,
      path: artifact.path,
      tokens: artifact.estimatedTokens ?? 0,
      sizeBytes: artifact.sizeBytes ?? 0,
      category: artifact.category || "unknown",
      flags: artifact.flags || [],
      recommendation: artifact.flags?.includes("full-pack")
        ? "exclude-by-default"
        : artifact.flags?.includes("generated")
          ? "prefer-excluding-from-default-context"
          : artifact.category === "repo-map"
            ? "prefer-for-budgeted-navigation"
            : "review-for-default-tier-fit",
    }))
    .sort((left, right) => right.tokens - left.tokens || left.key.localeCompare(right.key))
    .slice(0, limit);
}

function buildTokenLedger(manifest) {
  const profiles = listContextWindowProfiles();
  const tiers = Object.fromEntries(
    Object.keys(manifest?.contextTiers || {}).map(tier => [
      tier,
      Object.fromEntries(profiles.map(profile => [
        profile.id,
        buildTierBudget(manifest, tier, { modelProfile: profile.id }),
      ])),
    ])
  );

  return {
    generatedAtUtc: new Date().toISOString(),
    tokenEstimator: manifest?.tokenEstimator || null,
    repo: {
      artifactCount: Object.keys(manifest?.artifacts || {}).length,
      totalTokensAllArtifacts: Object.values(manifest?.artifacts || {})
        .reduce((sum, artifact) => sum + (artifact.estimatedTokens ?? 0), 0),
    },
    tiers,
  };
}

function buildContextBudgetReportMarkdown(manifest) {
  const profiles = listContextWindowProfiles();
  const lines = [
    "# Context Budget Report",
    "",
    `Default profile: ${DEFAULT_CONTEXT_WINDOW_PROFILE}`,
    "",
  ];

  for (const profile of profiles) {
    lines.push(`## ${profile.displayName}`);
    lines.push(`- Max context: ${profile.maxContextTokens.toLocaleString()}`);
    lines.push(`- Reserve output: ${profile.reserveOutputTokens.toLocaleString()}`);
    lines.push(`- Reserve tools: ${profile.reserveToolTokens.toLocaleString()}`);
    lines.push(`- Usable input: ${profile.usableInputTokens.toLocaleString()}`);
    lines.push("");

    for (const tier of Object.keys(manifest?.contextTiers || {})) {
      const budget = buildTierBudget(manifest, tier, { modelProfile: profile.id });
      lines.push(`- ${tier}: ${budget.estimatedTokens.toLocaleString()} tokens (${budget.fitsBudget ? "fits" : `overflow ${budget.overflowTokens.toLocaleString()}`})`);
    }
    lines.push("");
  }

  return lines.join("\n") + "\n";
}

function buildContextAuditReport(manifest, tokenLedger = null) {
  const audit = {
    oversizedTiers: [],
    hotspotArtifacts: buildTokenHotspots(manifest),
    findings: [],
  };

  const tiers = tokenLedger?.tiers || buildTokenLedger(manifest).tiers;
  for (const [tier, budgetsByProfile] of Object.entries(tiers)) {
    const localBudget = budgetsByProfile[DEFAULT_CONTEXT_WINDOW_PROFILE];
    if (localBudget && localBudget.fitsBudget === false) {
      audit.oversizedTiers.push({
        tier,
        estimatedTokens: localBudget.estimatedTokens,
        overflowTokens: localBudget.overflowTokens,
      });
      audit.findings.push(`${tier} exceeds the default local-32k usable budget.`);
    }
  }

  const artifactEntries = Object.entries(manifest?.artifacts || {});
  if (artifactEntries.some(([, artifact]) => artifact.flags?.includes("generated"))) {
    audit.findings.push("Generated artifacts are present and should be reviewed for default-tier inclusion.");
  }
  if (artifactEntries.some(([key]) => key === "repomixCompressed" || key === "repomixFull")) {
    audit.findings.push("RepoMix artifacts are available; prefer repo-map and symbol artifacts before loading them.");
  }
  if (artifactEntries.some(([, artifact]) => artifact.category === "documentation")) {
    audit.findings.push("Documentation artifacts exist alongside architecture summaries; review for duplication pressure.");
  }

  return audit;
}

export {
  buildContextAuditReport,
  buildContextBudgetReportMarkdown,
  buildTokenHotspots,
  buildTokenLedger,
};

export default {
  buildContextAuditReport,
  buildContextBudgetReportMarkdown,
  buildTokenHotspots,
  buildTokenLedger,
};
