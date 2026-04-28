"use strict";

/**
 * task-state.js
 * Manages task graph node status transitions within a session.
 * Only changes when node status rules or persistence semantics change.
 */

import { NODE_STATUSES } from "../workflow-constants.js";

/** Allowed forward transitions for each status. */
const VALID_TRANSITIONS = {
    [NODE_STATUSES.PENDING]:      new Set([NODE_STATUSES.IN_PROGRESS, NODE_STATUSES.BLOCKED, NODE_STATUSES.SKIPPED]),
    [NODE_STATUSES.IN_PROGRESS]:  new Set([NODE_STATUSES.COMPLETED, NODE_STATUSES.FAILED, NODE_STATUSES.BLOCKED]),
    [NODE_STATUSES.BLOCKED]:      new Set([NODE_STATUSES.PENDING, NODE_STATUSES.IN_PROGRESS]),
    [NODE_STATUSES.FAILED]:       new Set([NODE_STATUSES.PENDING]),
    [NODE_STATUSES.COMPLETED]:    new Set(),
    [NODE_STATUSES.SKIPPED]:      new Set(),
};

/**
 * Return true if transitioning from → to is valid.
 * @param {string} from
 * @param {string} to
 * @returns {boolean}
 */
function isValidTransition(from, to) {
    return Boolean(VALID_TRANSITIONS[from]?.has(to));
}

/**
 * Return all nodes in their initial pending state.
 * Nodes that already carry a non-pending status (pre-completed stubs) are left untouched.
 * @param {object[]} nodes
 * @returns {object[]}
 */
function initializeNodeStates(nodes) {
    return nodes.map(node => ({
        ...node,
        status: node.status ?? NODE_STATUSES.PENDING,
        result: node.result ?? null,
    }));
}

/**
 * Apply a status transition to a node in-place, returning updated node.
 * Throws if the transition is invalid.
 * @param {object} node
 * @param {string} newStatus
 * @returns {object}
 */
function applyNodeTransition(node, newStatus) {
    if (!isValidTransition(node.status, newStatus)) {
        throw new Error(
            `Invalid node transition: "${node.id}" ${node.status} -> ${newStatus}`,
        );
    }
    node.status = newStatus;
    return node;
}

/**
 * Merge an execution result into a node and apply a status transition.
 * @param {object} node
 * @param {object} result
 * @param {string} newStatus
 * @returns {object}
 */
function mergeNodeResult(node, result, newStatus) {
    node.result = {
        ...(node.result ?? {}),
        ...result,
        recordedAtUtc: new Date().toISOString(),
    };
    node.status = newStatus;
    return node;
}

export {
    VALID_TRANSITIONS,
    applyNodeTransition,
    initializeNodeStates,
    isValidTransition,
    mergeNodeResult,
};
