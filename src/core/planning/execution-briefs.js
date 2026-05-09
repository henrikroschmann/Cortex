"use strict";

import { readSkill } from "../skill-matcher.js";

const DOCUMENTATION_SKILL_ID = "update-repo-documentation";

function buildIntentSummary({ mode, task, tier, suggestedSkill, selectedContextPlan }) {
    const skillText = suggestedSkill
        ? `Start from the "${suggestedSkill.displayName}" skill and ${tier} context.`
        : `Use ${tier} context and repository patterns directly.`;
    const contextPlanText = selectedContextPlan?.strategy && selectedContextPlan.strategy !== "static-tier"
        ? ` Budget strategy: ${selectedContextPlan.strategy}.`
        : "";
    const escalationText = selectedContextPlan?.escalation?.available
        ? ` Static ${selectedContextPlan.escalation.targetTier || tier} bundle remains an explicit escalation path.`
        : "";

    if (mode === "plan") {
        return `Plan how to "${task}". ${skillText}${contextPlanText}${escalationText} Produce ordered steps, touched areas, risks, and validation guidance.`;
    }

    if (mode === "fix") {
        return `Diagnose and fix "${task}". ${skillText}${contextPlanText}${escalationText} Prefer the smallest safe correction with clear validation.`;
    }

    return `Implement "${task}". ${skillText}${contextPlanText}${escalationText} Apply repository conventions in the external MCP agent runtime.`;
}

function buildModeInstructions({ mode, task, suggestedSkill, tier, documentationSkill, tokenPolicy, selectedContextPlan }) {
    const skillName = suggestedSkill ? suggestedSkill.displayName : "the matching repository pattern";
    const documentationSkillText = documentationSkill
        ? `Use the "${documentationSkill.displayName}" skill for the final documentation phase.`
        : "Use the repository documentation conventions visible in the target repo for the final documentation phase.";
    const commonConstraints = [
        "Use the selected .cortex artifacts as the primary source of repo context.",
        "Keep reasoning and file edits in the external MCP-capable agent runtime.",
        "Do not invent frameworks, folders, or conventions that are not supported by the loaded context.",
    ];
    if (tokenPolicy?.outputMode === "terse") {
        commonConstraints.push("Return compact, delta-oriented output with no repeated framing or unnecessary narration.");
    }
    if (selectedContextPlan?.strategy && selectedContextPlan.strategy !== "static-tier") {
        commonConstraints.push(`Stay within the active context strategy: ${selectedContextPlan.strategy}.`);
    }
    if (selectedContextPlan?.escalation?.available) {
        commonConstraints.push(`Treat static ${selectedContextPlan.escalation.targetTier || tier} loading as explicit escalation, not the default baseline path.`);
    }
    const documentationStep = `Finish by updating the target repository documentation for the implemented change, including Mermaid sequence diagrams when the change affects runtime flow, integration flow, or architecture. ${documentationSkillText}`;
    const documentationOutputs = [
        "Documentation updates in the target repository that explain the delivered behavior.",
        "Mermaid sequence diagrams in the target repository when the change introduces or changes an important flow.",
    ];

    if (mode === "plan") {
        return {
            mode,
            objective: `Produce a decision-ready implementation plan for "${task}".`,
            workflow: [
                `Review ${tier} context and the ${skillName} guidance before planning.`,
                "Map the likely files or modules involved.",
                "Call out implementation risks, missing information, and validation steps.",
                `Include a final documentation step in the target repository for code changes, with Mermaid diagrams when flows or architecture are affected. ${documentationSkillText}`,
            ],
            outputRequirements: [
                "Ordered implementation steps.",
                "Files, modules, or subsystems likely to change.",
                "Risks, assumptions, and follow-up checks.",
                "Target-repository documentation updates required after implementation.",
            ],
            constraints: commonConstraints,
        };
    }

    if (mode === "fix") {
        return {
            mode,
            objective: `Diagnose "${task}" and implement the smallest safe correction.`,
            workflow: [
                "Start from the diagnostic hints and verify the likely failure surface in the loaded artifacts.",
                `Use ${skillName} guidance if it applies to the failure area.`,
                "Implement the narrowest fix that resolves the issue without broad refactors.",
                "Validate the fix and note any residual risk.",
                documentationStep,
            ],
            outputRequirements: [
                "Root-cause hypothesis tied to repo context.",
                "Minimal code change or patch.",
                "Validation results or explicit follow-up checks.",
                ...documentationOutputs,
            ],
            constraints: commonConstraints,
        };
    }

    return {
        mode,
        objective: `Implement "${task}" using repository context and skill guidance.`,
        workflow: [
            `Review ${tier} context and the ${skillName} guidance first.`,
            "Identify the smallest coherent change set.",
            "Implement in the external agent runtime using established repo patterns.",
            "Validate the result and report blockers if the context is insufficient.",
            documentationStep,
        ],
        outputRequirements: [
            "Code changes or a patch proposal.",
            "Files touched and why.",
            "Validation summary or blockers.",
            ...documentationOutputs,
        ],
        constraints: commonConstraints,
    };
}

function buildDiagnosticHints(task, artifacts, suggestedSkill) {
    const t = String(task || "").toLowerCase();
    const hints = [];

    if (/timeout|retry|transient/.test(t)) {
        hints.push("Check retry policies, timeout values, and whether cancellation is propagated through async calls.");
    }
    if (/auth|401|403|permission|forbidden|unauthor/.test(t)) {
        hints.push("Inspect authorization middleware, policy usage, and any credential or secret-loading path tied to the request.");
    }
    if (/nats|message|consumer|publish|queue/.test(t)) {
        hints.push("Inspect subject naming, serializer usage, and ack or dead-letter handling around the message flow.");
    }
    if (/trace|otel|metric|observ|log/.test(t)) {
        hints.push("Check existing instrumentation patterns, span or meter registration, and whether attributes are propagated consistently.");
    }
    if (/mongo|database|query|repository|sql/.test(t)) {
        hints.push("Inspect repository filters, tenant scoping, and query limits before changing data-access code.");
    }

    if (artifacts.length > 0) {
        hints.push(`Start with the loaded artifacts: ${artifacts.map(artifact => artifact.key).join(", ")}.`);
    }
    if (suggestedSkill) {
        hints.push(`Review the "${suggestedSkill.displayName}" skill first for repo-specific conventions.`);
    }
    if (hints.length === 0) {
        hints.push("Start from the smallest module implicated by the task and confirm the failure surface before editing code.");
    }

    return hints;
}

function buildCliSummary({ taskEnvelope, skillExecutionBrief }) {
    const lines = [
        `${taskEnvelope.mode.toUpperCase()}: ${taskEnvelope.task}`,
        `Repo: ${taskEnvelope.repoPath}`,
        `Context tier: ${taskEnvelope.tier} (${taskEnvelope.estimatedTokens} estimated tokens)`,
        `Context strategy: ${taskEnvelope.selectedContextPlan?.strategy || "static-tier"}`,
        `Suggested skill: ${taskEnvelope.suggestedSkill ? taskEnvelope.suggestedSkill.displayName : "none"}`,
        `Artifacts: ${taskEnvelope.artifacts.map(artifact => artifact.key).join(", ") || "none"}`,
        `Intent: ${taskEnvelope.intentSummary}`,
        `Recommended next MCP tool: ${taskEnvelope.recommendedNextTool}`,
    ];

    if (skillExecutionBrief?.supplementalSkills?.length) {
        lines.push(`Supplemental skills: ${skillExecutionBrief.supplementalSkills.map(skill => skill.displayName).join(", ")}`);
    }
    if (skillExecutionBrief?.diagnosticHints?.length) {
        lines.push(`Diagnostic hints: ${skillExecutionBrief.diagnosticHints.join(" | ")}`);
    }

    return lines.join("\n");
}

function getSupplementalSkills(mode, options = {}) {
    if (!["plan", "run", "fix", "implement"].includes(mode)) return [];

    const documentationSkill = readSkill(DOCUMENTATION_SKILL_ID, options);
    return documentationSkill ? [documentationSkill] : [];
}

export default {
    DOCUMENTATION_SKILL_ID,
    buildCliSummary,
    buildDiagnosticHints,
    buildIntentSummary,
    buildModeInstructions,
    getSupplementalSkills,
};
