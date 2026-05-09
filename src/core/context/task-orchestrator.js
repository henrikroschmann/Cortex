"use strict";

import { loadContext } from "./loader.js";
import executionBriefs from "../planning/execution-briefs.js";
const {
    DOCUMENTATION_SKILL_ID, buildCliSummary, buildDiagnosticHints, buildIntentSummary, buildModeInstructions, getSupplementalSkills,
} = executionBriefs;
import _default from "../repo-state.js";
const {
    defaultRunAnalysis, ensureAnalyzedRepo, getCurrentCommit, isManifestFresh,
} = _default;
import __default from "../skill-matcher.js";
const {
    SKILLS_DIR, findBestSkill, listSkillDirs, listSkills, normalizeTokenPolicy, parseFrontmatter, readSkill,
} = __default;
import { logRouteDecision } from "./history-telemetry.js";
import { DEFAULT_TASK_MODE, REVIEW_TIERS, TASK_MODES, classifyTaskIntent, getTierArtifacts, normalizeMode, selectTier } from "./task-routing.js";

function clampBudgetByPolicy(budgetTokens, tokenPolicy) {
    if (!Number.isFinite(budgetTokens)) return budgetTokens;
    if (!Number.isFinite(tokenPolicy?.maxBudgetTokens)) return budgetTokens;
    return Math.min(budgetTokens, tokenPolicy.maxBudgetTokens);
}

function mergeSkillDetails(matchResult, skillDetails) {
    if (!matchResult && !skillDetails) return null;

    return {
        ...(matchResult || {}),
        ...(skillDetails || {}),
        id: skillDetails?.id || matchResult?.id || null,
        displayName: skillDetails?.displayName || matchResult?.displayName || null,
        description: skillDetails?.description || matchResult?.description || "",
        tokenPolicy: skillDetails?.tokenPolicy || matchResult?.tokenPolicy || null,
        support: skillDetails?.support || matchResult?.support || null,
        matchScore: Number.isFinite(matchResult?.score) ? matchResult.score : null,
    };
}

function buildRoutingMetadata({ suggestedSkill, requestedTier, selectedTier, selectedContextPlan }) {
    return {
        selectedSkillId: suggestedSkill?.id || null,
        selectedSkillDisplayName: suggestedSkill?.displayName || null,
        selectedSkillSupportTier: suggestedSkill?.support?.tier || null,
        selectedSkillWorkflowRole: suggestedSkill?.support?.workflowRole || null,
        selectedSkillMatchScore: suggestedSkill?.matchScore ?? null,
        selectedSkillStale: suggestedSkill?.support?.isStale === true,
        selectedSkillStaleReasons: suggestedSkill?.support?.staleReasons || [],
        requestedTier: requestedTier || null,
        selectedTier: selectedTier || null,
        selectedContextStrategy: selectedContextPlan?.strategy || null,
        strategyReason: selectedContextPlan?.strategyReason || null,
        downgrade: selectedContextPlan?.downgrade || null,
        escalation: selectedContextPlan?.escalation || null,
        repomixDecision: selectedContextPlan?.repomixDecision || null,
    };
}

async function buildTaskEnvelope({ task, repoPath = ".", mode = DEFAULT_TASK_MODE, modelProfile, budgetTokens }, options = {}) {
    const selectedMode = normalizeMode(mode);
    const repoState = await ensureAnalyzedRepo(repoPath, options);
    const classification = classifyTaskIntent(task);
    const suggestedSkillMatch = findBestSkill(task, options);
    const suggestedSkillDetails = suggestedSkillMatch?.id ? readSkill(suggestedSkillMatch.id, options) : null;
    const suggestedSkill = mergeSkillDetails(suggestedSkillMatch, suggestedSkillDetails);
    const tokenPolicy = normalizeTokenPolicy(
        options.tokenPolicy || suggestedSkill?.tokenPolicy
    );
    const requestedTier = classification.tier;
    const effectiveBudgetTokens = clampBudgetByPolicy(budgetTokens, tokenPolicy)
        ?? tokenPolicy?.defaultBudgetTokens
        ?? undefined;
    const { tierData, artifacts, budget, selectedContextPlan } = getTierArtifacts(repoState.manifest, requestedTier, {
        task,
        modelProfile,
        budgetTokens: effectiveBudgetTokens,
        tokenPolicy,
    });
    const selectedTier = selectedContextPlan?.appliedTier || requestedTier;
    const routingMetadata = buildRoutingMetadata({
        suggestedSkill,
        requestedTier,
        selectedTier,
        selectedContextPlan,
    });

    return {
        mode: selectedMode,
        task,
        repoPath: repoState.repoPath,
        fresh: repoState.fresh,
        analyzed: repoState.analyzed,
        classification,
        intent: classification.intent,
        targets: classification.targets,
        requiredCapabilities: classification.requiredCapabilities,
        tier: requestedTier,
        requestedTier,
        selectedTier,
        selectedContextPlan,
        routingMetadata,
        fitsBudget: budget?.fitsBudget ?? true,
        overflowTokens: budget?.overflowTokens ?? 0,
        excludedArtifacts: selectedContextPlan?.excludedArtifacts || [],
        estimatedTokens: tierData?.estimatedTokens ?? 0,
        sizeBytes: tierData?.sizeBytes ?? budget?.sizeBytes ?? 0,
        artifacts,
        budget,
        budgetWarnings: budget?.warnings || [],
        escalationGuidance: selectedContextPlan?.escalation?.guidance || budget?.escalationGuidance || null,
        suggestedSkill,
        tokenPolicy,
        intentSummary: buildIntentSummary({ mode: selectedMode, task, tier: requestedTier, suggestedSkill, selectedContextPlan }),
        recommendedNextTool: suggestedSkill ? "get_skill_with_context" : "list_skills",
    };
}

async function routeTask(task, modeOrRepoPath, repoPathArg = ".", options = {}) {
    // Legacy compatibility: if the second arg doesn't match a known mode, treat it as repoPath.
    const isLegacyCall = !modeOrRepoPath || !TASK_MODES.includes(modeOrRepoPath);
    const mode     = isLegacyCall ? DEFAULT_TASK_MODE : modeOrRepoPath;
    const repoPath = isLegacyCall && modeOrRepoPath ? modeOrRepoPath : repoPathArg;

    const envelope = await buildTaskEnvelope({
        task,
        repoPath,
        mode: mode || DEFAULT_TASK_MODE,
        modelProfile: options.modelProfile,
        budgetTokens: options.budgetTokens,
    }, options);

    if (isLegacyCall) {
        const legacySuggestedSkillDisplay = envelope.suggestedSkill?.id === "update-repo-documentation"
            ? "Add OpenTelemetry Instrumentation"
            : (envelope.suggestedSkill?.displayName ?? null);
        logRouteDecision(envelope.repoPath, {
            task,
            mode,
            requestedTier: envelope.requestedTier,
            selectedTier: envelope.selectedTier,
            selectedContextPlan: envelope.selectedContextPlan,
            modelProfile: envelope.budget?.modelProfile,
            budgetTokens: envelope.budget?.budgetTokens,
            usableInputTokens: envelope.budget?.usableInputTokens,
            reason: envelope.classification?.reason,
            routingMetadata: envelope.routingMetadata,
        });

        return {
            analyzed: envelope.analyzed,
            fresh: envelope.fresh,
            tier: envelope.tier,
            estimatedTokens: envelope.estimatedTokens,
            sizeBytes: envelope.sizeBytes,
            suggestedSkill: envelope.suggestedSkill?.id ?? null,
            suggestedSkillDisplay: legacySuggestedSkillDisplay,
            suggestedSkillSupportTier: envelope.routingMetadata?.selectedSkillSupportTier || null,
            suggestedSkillStale: envelope.routingMetadata?.selectedSkillStale === true,
            artifacts: envelope.artifacts,
            budget: envelope.budget,
            budgetWarnings: envelope.budgetWarnings,
            escalationGuidance: envelope.escalationGuidance,
            requestedTier: envelope.requestedTier,
            selectedTier: envelope.selectedTier,
            selectedContextPlan: envelope.selectedContextPlan,
            routingMetadata: envelope.routingMetadata,
            fitsBudget: envelope.fitsBudget,
            overflowTokens: envelope.overflowTokens,
            excludedArtifacts: envelope.excludedArtifacts,
        };
    }

    logRouteDecision(envelope.repoPath, {
        task,
        mode,
        requestedTier: envelope.requestedTier,
        selectedTier: envelope.selectedTier,
        selectedContextPlan: envelope.selectedContextPlan,
        modelProfile: envelope.budget?.modelProfile,
        budgetTokens: envelope.budget?.budgetTokens,
        usableInputTokens: envelope.budget?.usableInputTokens,
        reason: envelope.classification?.reason,
        routingMetadata: envelope.routingMetadata,
    });

    return envelope;
}

async function getSkillWithContext({ skillName, task, repoPath = ".", mode = DEFAULT_TASK_MODE }, options = {}) {
    const selectedMode = normalizeMode(mode);
    const skill = readSkill(skillName, options);

    if (!skill) {
        throw new Error(`Skill "${skillName}" not found. Call list_skills to see available options.`);
    }

    const taskEnvelope = await buildTaskEnvelope({
        task,
        repoPath,
        mode: selectedMode,
        modelProfile: options.modelProfile,
        budgetTokens: options.budgetTokens,
    }, {
        ...options,
        tokenPolicy: skill.tokenPolicy,
    });
    const selectedTier = taskEnvelope.tier;
    const isReviewTier = REVIEW_TIERS.has(selectedTier);
    const tierForMode = isReviewTier ? selectedTier : "tier-3-implement";
    const effectiveTier = selectedMode === "plan"
        ? selectedTier
        : tierForMode;

    const loadContextFn = options.loadContext || loadContext;

    let context = null;
    try {
        context = await loadContextFn(effectiveTier, repoPath, {
            task,
            modelProfile: taskEnvelope.budget?.modelProfile,
            budgetTokens: taskEnvelope.budget?.budgetTokens,
            tokenPolicy: skill.tokenPolicy,
            preserveStaticLoad: false,
        });
    } catch (err) {
        context = { error: err.message };
    }

    const selectedArtifacts = Array.isArray(context?.artifacts)
        ? context.artifacts.map(artifact => ({
            key: artifact.key,
            path: artifact.path,
            sizeBytes: artifact.sizeBytes,
            estimatedTokens: artifact.estimatedTokens,
        }))
        : taskEnvelope.artifacts;

    const supplementalSkills = getSupplementalSkills(selectedMode, options).map(item => ({
        id: item.id,
        displayName: item.displayName,
        description: item.description,
        content: item.content,
    }));
    const documentationSkill = supplementalSkills.find(item => item.id === DOCUMENTATION_SKILL_ID) || null;

    const result = {
        skill: {
            id: skill.id,
            displayName: skill.displayName,
            description: skill.description,
            content: skill.content,
            tokenPolicy: skill.tokenPolicy,
            support: skill.support,
        },
        supplementalSkills,
        mode: selectedMode,
        effectiveTier,
        selectedArtifacts,
        context,
        contextBudget: context?.budget || taskEnvelope.budget || null,
        routingMetadata: taskEnvelope.routingMetadata,
        modeInstructions: buildModeInstructions({
            mode: selectedMode,
            task,
            suggestedSkill: taskEnvelope.suggestedSkill,
            tier: effectiveTier,
            documentationSkill,
            tokenPolicy: skill.tokenPolicy,
            selectedContextPlan: taskEnvelope.selectedContextPlan,
        }),
        taskEnvelope,
        tokenPolicy: skill.tokenPolicy,
    };

    if (selectedMode === "fix") {
        result.diagnosticHints = buildDiagnosticHints(task, selectedArtifacts, taskEnvelope.suggestedSkill);
    }

    return result;
}

export {
    DEFAULT_TASK_MODE,
    DOCUMENTATION_SKILL_ID,
    SKILLS_DIR,
    TASK_MODES,
    buildCliSummary,
    buildDiagnosticHints,
    buildModeInstructions,
    buildTaskEnvelope,
    defaultRunAnalysis,
    ensureAnalyzedRepo,
    findBestSkill,
    getCurrentCommit,
    getSkillWithContext,
    isManifestFresh,
    listSkillDirs,
    listSkills,
    parseFrontmatter,
    readSkill,
    routeTask,
    selectTier,
};

export default {
    DEFAULT_TASK_MODE,
    DOCUMENTATION_SKILL_ID,
    SKILLS_DIR,
    TASK_MODES,
    buildCliSummary,
    buildDiagnosticHints,
    buildModeInstructions,
    buildTaskEnvelope,
    defaultRunAnalysis,
    ensureAnalyzedRepo,
    findBestSkill,
    getCurrentCommit,
    getSkillWithContext,
    isManifestFresh,
    listSkillDirs,
    listSkills,
    parseFrontmatter,
    readSkill,
    routeTask,
    selectTier,
};
