"use strict";

import { buildTierBudget } from "./budget-profile.js";
import { selectContextPlan } from "./context-selection.js";

const TASK_MODES = ["plan", "run", "fix", "implement"];
const DEFAULT_TASK_MODE = "run";
const REVIEW_TIERS = new Set(["tier-4-review", "tier-5-full"]);
const INTENTS = [
    "understand",
    "navigate",
    "feature",
    "bug",
    "architecture_compliance",
    "pattern_extract",
    "service_scaffold",
    "review",
];

const INTENT_RULES = [
    {
        intent: "architecture_compliance",
        tier: "tier-4-review",
        requiredCapabilities: ["load_decisions", "load_architecture_graph", "evaluate_contracts", "produce_evidence_report"],
        keywords: ["adr", "nfr", "compliance", "contract", "policy", "architecture decision", "known decision", "governance"],
    },
    {
        intent: "service_scaffold",
        tier: "tier-3-implement",
        requiredCapabilities: ["load_pattern_package", "produce_service_blueprint", "recommend_verification"],
        keywords: ["scaffold", "new service", "create service", "service blueprint", "from pattern", "based on existing service"],
    },
    {
        intent: "pattern_extract",
        tier: "tier-4-review",
        requiredCapabilities: ["load_architecture_graph", "extract_reference_pattern", "produce_pattern_package"],
        keywords: ["golden path", "pattern extract", "extract pattern", "reference pattern", "reuse pattern", "service pattern"],
    },
    {
        intent: "bug",
        tier: "tier-3-implement",
        requiredCapabilities: ["trace_impact", "load_local_context", "recommend_tests"],
        keywords: ["bug", "fix", "debug", "failure", "failing", "troubleshoot", "incident", "regression", "repair"],
    },
    {
        intent: "feature",
        tier: "tier-3-implement",
        requiredCapabilities: ["load_local_context", "trace_impact", "produce_feature_plan", "recommend_tests"],
        keywords: ["feature", "implement", "add", "extend", "build", "wire", "migrate"],
    },
    {
        intent: "review",
        tier: "tier-4-review",
        requiredCapabilities: ["load_architecture_graph", "trace_impact", "produce_review_findings"],
        keywords: ["review", "audit", "inspect", "validate", "check", "risk"],
    },
    {
        intent: "understand",
        tier: "tier-1-orient",
        requiredCapabilities: ["load_orientation_artifacts"],
        keywords: ["what is", "explain", "describe", "overview", "understand", "how does"],
    },
    {
        intent: "navigate",
        tier: "tier-2-navigate",
        requiredCapabilities: ["load_navigation_artifacts", "search_symbols"],
        keywords: ["where", "locate", "find", "map", "relationship", "trace", "impact"],
    },
];

function normalizeMode(mode) {
    return TASK_MODES.includes(mode) ? mode : DEFAULT_TASK_MODE;
}

function selectTier(task) {
    return classifyTaskIntent(task).tier;
}

function extractTargets(task) {
    const text = String(task || "");
    const targets = new Set();
    const quoted = [...text.matchAll(/["'`](.+?)["'`]/g)].map(match => match[1].trim());
    quoted.forEach(target => {
        if (target.length > 1) targets.add(target);
    });

    for (const match of text.matchAll(/\b([A-Z][A-Za-z0-9_]*(?:Service|Controller|Repository|Store|Policy|Event|Dto|ADR|NFR)[A-Za-z0-9_]*)\b/g)) {
        targets.add(match[1]);
    }

    if (/\bADRs?\b/i.test(text)) targets.add("ADR");
    if (/\bNFRs?\b/i.test(text)) targets.add("NFR");
    if (/\brepository|repo\b/i.test(text)) targets.add("repository");

    return [...targets].slice(0, 12);
}

function scoreIntent(text, rule) {
    const matches = rule.keywords.filter(keyword => text.includes(keyword));
    return {
        matches,
        score: matches.length,
    };
}

function legacyTierForTask(task) {
    const t = String(task || "").toLowerCase();
    const fullKw = ["debug", "trace", "cross-cutting", "dependency", "impact", "all files"];
    const reviewKw = ["review", "audit", "check", "validate", "inspect", "analyze", "lint"];
    const implementKw = [
        "create", "add", "scaffold", "wire", "implement", "build", "write",
        "register", "fix", "migrate", "refactor", "update", "extend",
    ];
    const orientKw = [
        "where", "what is", "explain", "describe", "overview", "understand",
        "how does", "show me",
    ];

    if (fullKw.some(keyword => t.includes(keyword))) return "tier-5-full";
    if (reviewKw.some(keyword => t.includes(keyword))) return "tier-4-review";
    if (implementKw.some(keyword => t.includes(keyword))) return "tier-3-implement";
    if (orientKw.some(keyword => t.includes(keyword))) return "tier-1-orient";
    return "tier-2-navigate";
}

function classifyTaskIntent(task) {
    const text = String(task || "").toLowerCase();
    const ranked = INTENT_RULES
        .map(rule => ({ rule, ...scoreIntent(text, rule) }))
        .filter(item => item.score > 0)
        .sort((left, right) => right.score - left.score);

    const selected = ranked[0];
    if (selected) {
        const confidence = Math.min(0.95, 0.55 + selected.score * 0.15);
        return {
            intent: selected.rule.intent,
            targets: extractTargets(task),
            requiredCapabilities: selected.rule.requiredCapabilities,
            tier: selected.rule.tier,
            confidence,
            reason: `Matched ${selected.rule.intent} intent using: ${selected.matches.join(", ")}.`,
            fallback: false,
        };
    }

    const tier = legacyTierForTask(task);
    const fallbackIntent = tier === "tier-1-orient"
        ? "understand"
        : tier === "tier-3-implement"
            ? "feature"
            : REVIEW_TIERS.has(tier)
                ? "review"
                : "navigate";

    const fallbackCapabilities = INTENT_RULES.find(rule => rule.intent === fallbackIntent)?.requiredCapabilities || [];
    return {
        intent: fallbackIntent,
        targets: extractTargets(task),
        requiredCapabilities: fallbackCapabilities,
        tier,
        confidence: 0.45,
        reason: "No explicit intent rule matched; selected tier using legacy keyword fallback.",
        fallback: true,
    };
}

function getTierArtifacts(manifest, tier, options = {}) {
  const tierData = manifest.contextTiers?.[tier];
  const requestedArtifacts = (tierData?.artifacts || [])
    .map(key => ({
      key,
      path: manifest.artifacts[key]?.path,
            estimatedTokens: manifest.artifacts[key]?.estimatedTokens ?? 0,
            sizeBytes: manifest.artifacts[key]?.sizeBytes ?? 0,
            category: manifest.artifacts[key]?.category || "unknown",
            flags: manifest.artifacts[key]?.flags || [],
        }))
    .filter(artifact => artifact.path);
  const budget = buildTierBudget(manifest, tier, options);
  const selectedContextPlan = selectContextPlan(manifest, {
        requestedTier: tier,
        task: options.task,
        modelProfile: options.modelProfile,
        budgetTokens: options.budgetTokens,
        tokenPolicy: options.tokenPolicy,
        preserveStaticLoad: options.preserveStaticLoad === true,
  });
  const artifacts = Array.isArray(selectedContextPlan?.selectedArtifacts) && options.preserveStaticLoad !== true
    ? selectedContextPlan.selectedArtifacts
    : requestedArtifacts;

  return {
    tierData,
    artifacts,
    requestedArtifacts,
    budget,
    selectedContextPlan,
  };
}

export {
    DEFAULT_TASK_MODE,
    INTENTS,
    REVIEW_TIERS,
    TASK_MODES,
    classifyTaskIntent,
    getTierArtifacts,
    normalizeMode,
    selectTier,
};

export default {
    DEFAULT_TASK_MODE,
    INTENTS,
    REVIEW_TIERS,
    TASK_MODES,
    classifyTaskIntent,
    getTierArtifacts,
    normalizeMode,
    selectTier,
};
