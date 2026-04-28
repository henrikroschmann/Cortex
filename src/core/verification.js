"use strict";

/**
 * verification.js
 * Classifies and normalises verification results into a standard shape.
 * Only changes when verification strategy or failure taxonomy changes.
 */

import { VALIDATION_PROFILES } from "./workflow-constants.js";

/**
 * Retrieve a validation profile by id, falling back to repo_default.
 * @param {string} [profile="repo_default"]
 * @returns {object}
 */
function getValidationProfile(profile = "repo_default") {
    return VALIDATION_PROFILES[profile] ?? VALIDATION_PROFILES.repo_default;
}

/**
 * Classify a raw verification result into a human-readable failure category.
 * Returns "passed" when the result is successful.
 * @param {object} result
 * @returns {string}
 */
function classifyVerification(result = {}) {
    const summary = String(result.summary || "").toLowerCase();

    if (result.classification)                                          return result.classification;
    if (result.policyViolation)                                         return "policy violation";
    if (/(build|syntax|compile)/.test(summary))                         return "build_or_syntax_error";
    if (/(test|assert|spec)/.test(summary))                             return "test_failure";
    if (/(lint|format|style)/.test(summary))                            return "lint_or_style";
    if (/(tool|environment|missing dependency|command not found)/.test(summary)) return "environment_or_tooling";
    if (/(flaky|intermittent)/.test(summary))                           return "likely_flaky";
    if (/(context|missing information|unknown file|unclear)/.test(summary))      return "insufficient_context";

    return result.success ? "passed" : "environment_or_tooling";
}

/**
 * Normalize a raw verification result into a stable, enriched shape.
 * @param {object} [result={}]  Raw result from the executor.
 * @param {string} [profile="repo_default"]  Validation profile id.
 * @returns {object}
 */
function normalizeVerificationResult(result = {}, profile = "repo_default") {
    const selectedProfile = getValidationProfile(profile);
    const success         = Boolean(result.success);
    const classification  = success ? "passed" : classifyVerification(result);

    return {
        profile:        selectedProfile.id,
        success,
        classification,
        summary:        result.summary ?? (success ? "Validation passed." : "Validation failed."),
        evidence:       Array.isArray(result.evidence) ? result.evidence : [],
        commands:       Array.isArray(result.commands) ? result.commands : selectedProfile.commandHints,
        verifiedAtUtc:  new Date().toISOString(),
    };
}

export {
    classifyVerification,
    getValidationProfile,
    normalizeVerificationResult,
};
