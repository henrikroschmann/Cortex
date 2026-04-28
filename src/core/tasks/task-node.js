"use strict";

/**
 * task-node.js
 * Defines task graph node structure and factory.
 * Only changes when node schema or supported node types change.
 */

import { NODE_TYPES, NODE_STATUSES } from "../workflow-constants.js";

/**
 * Factory: create a task graph node with validated defaults.
 * @param {string} id
 * @param {string} type        One of NODE_TYPES values.
 * @param {string} title       Short display label.
 * @param {string} objective   Detailed instruction for the executor.
 * @param {object} [extra]     Optional overrides.
 * @returns {object}
 */
function createNode(id, type, title, objective, extra = {}) {
    return {
        id,
        type,
        title,
        objective,
        status:          extra.status          ?? NODE_STATUSES.PENDING,
        allowedActions:  extra.allowedActions  ?? [],
        expectedOutput:  extra.expectedOutput  ?? {},
        retryPolicy:     extra.retryPolicy     ?? { maxAttempts: 1 },
        requiresApproval: Boolean(extra.requiresApproval),
        metadata:        extra.metadata        ?? {},
        result:          extra.result          ?? null,
    };
}

/**
 * Return true if the given object is a valid task node.
 * @param {unknown} obj
 * @returns {boolean}
 */
function isTaskNode(obj) {
    return (
        obj !== null &&
        typeof obj === "object" &&
        typeof obj.id === "string" &&
        typeof obj.type === "string" &&
        typeof obj.status === "string"
    );
}

/**
 * Return all defined node type constants.
 * @returns {string[]}
 */
function getNodeTypes() {
    return Object.values(NODE_TYPES);
}

export {
    createNode,
    getNodeTypes,
    isTaskNode,
    NODE_TYPES,
};
