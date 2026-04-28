"use strict";

/**
 * adapter-registry.js
 * Catalog of execution adapter specifications.
 * Only changes when new adapter profiles are added or existing specs change.
 */

import { EXECUTION_ADAPTERS } from "../workflow-constants.js";

/**
 * Return all registered execution adapter specs.
 * @returns {object[]}
 */
function listExecutionAdapters() {
    return Object.values(EXECUTION_ADAPTERS);
}

/**
 * Return the adapter spec for the given id. Falls back to generic_mcp_agent.
 * @param {string} [adapterId="generic_mcp_agent"]
 * @returns {object}
 */
function getExecutionAdapter(adapterId = "generic_mcp_agent") {
    return EXECUTION_ADAPTERS[adapterId] ?? EXECUTION_ADAPTERS.generic_mcp_agent;
}

/**
 * Return true if the given id maps to a registered adapter.
 * @param {string} adapterId
 * @returns {boolean}
 */
function isValidAdapter(adapterId) {
    return Object.hasOwn(EXECUTION_ADAPTERS, adapterId);
}

export {
    getExecutionAdapter,
    isValidAdapter,
    listExecutionAdapters,
};
