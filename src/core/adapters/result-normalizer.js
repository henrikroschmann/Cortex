"use strict";

/**
 * result-normalizer.js
 * Standardizes execution results from any adapter into a stable shape.
 * Only changes when the result schema or normalization logic changes.
 */

/**
 * Map a raw status string to a NODE_STATUSES value.
 * @param {string} rawStatus
 * @returns {string}
 */
function normalizeNodeStatus(rawStatus) {
    const STATUS_MAP = {
        completed: "completed",
        done:      "completed",
        success:   "completed",
        failed:    "failed",
        error:     "failed",
        blocked:   "blocked",
        pending:   "pending",
    };
    return STATUS_MAP[String(rawStatus || "").toLowerCase()] ?? "completed";
}

/**
 * Normalize an execution result from an adapter into a stable envelope.
 * @param {object} result         Raw result payload from the executor.
 * @param {object} adapter        Adapter spec (from adapter-registry).
 * @param {string} nodeType       The node type being completed.
 * @returns {object}
 */
function normalizeResult(result = {}, adapter = {}, nodeType = "") {
    return {
        adapterId:    adapter.id ?? "unknown",
        nodeType,
        success:      result.status === "completed" || result.success === true,
        status:       normalizeNodeStatus(result.status),
        summary:      result.summary       ?? result.reasoningSummary ?? "",
        filesTouched: result.filesTouched  ?? [],
        evidence:     result.evidence      ?? [],
        memory:       result.memory        ?? {},
        raw:          result,
        recordedAtUtc: new Date().toISOString(),
    };
}

/**
 * Extract an error signal from a result, or return null if the result is successful.
 * @param {object} result
 * @returns {Error|null}
 */
function extractErrorSignal(result = {}) {
    if (result.success === false || result.status === "failed") {
        return new Error(result.summary || result.error || "Execution failed with unknown error.");
    }
    return null;
}

export {
    extractErrorSignal,
    normalizeNodeStatus,
    normalizeResult,
};
