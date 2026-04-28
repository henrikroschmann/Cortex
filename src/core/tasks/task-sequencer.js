"use strict";

/**
 * task-sequencer.js
 * Finds the next actionable node in a task graph by inspecting node statuses.
 * Only changes when sequencing or dependency-resolution rules change.
 */

import { NODE_STATUSES, SESSION_STATUSES } from "../workflow-constants.js";

/**
 * Return the first pending node that is eligible to run.
 * A node is actionable when it is in PENDING status and the session is not
 * completed or failed.
 *
 * @param {object} session  Full session state including taskGraph.
 * @returns {object|null}   Next actionable node, or null if none.
 */
function getNextActionableNode(session) {
    if (session.status === SESSION_STATUSES.COMPLETED ||
        session.status === SESSION_STATUSES.FAILED) {
        return null;
    }

    return session.taskGraph.nodes.find(
        node => node.status === NODE_STATUSES.PENDING,
    ) ?? null;
}

/**
 * Return true if any node in the graph is still actionable.
 * @param {object} taskGraph  Object with a nodes array.
 * @returns {boolean}
 */
function hasActionableNodes(taskGraph) {
    return taskGraph.nodes.some(
        node => node.status === NODE_STATUSES.PENDING ||
                node.status === NODE_STATUSES.IN_PROGRESS,
    );
}

/**
 * Resolve whether the repair node should be re-activated after a verification failure.
 * Mutates the nodes in place. Returns the repair node or null.
 *
 * @param {object[]} nodes
 * @param {boolean}  verificationPassed
 * @returns {object|null}
 */
function resolveRepairFlow(nodes, verificationPassed) {
    const repairNode = nodes.find(n => n.id === "repair");
    const verifyNode = nodes.find(n => n.id === "verify");
    const docsNode   = nodes.find(n => n.id === "docs");

    if (!repairNode) return null;

    if (!verificationPassed) {
        repairNode.status = NODE_STATUSES.PENDING;
        if (verifyNode)  verifyNode.status  = NODE_STATUSES.BLOCKED;
    } else {
        repairNode.status = NODE_STATUSES.SKIPPED;
        if (docsNode) docsNode.status = NODE_STATUSES.PENDING;
    }

    return repairNode;
}

/**
 * Re-activate the verify node when a repair node completes successfully.
 * Mutates nodes in place.
 *
 * @param {object[]} nodes
 */
function reactivateVerifyAfterRepair(nodes) {
    const verifyNode = nodes.find(n => n.id === "verify");
    if (verifyNode && verifyNode.status === NODE_STATUSES.BLOCKED) {
        verifyNode.status = NODE_STATUSES.PENDING;
    }
}

export {
    getNextActionableNode,
    hasActionableNodes,
    reactivateVerifyAfterRepair,
    resolveRepairFlow,
};
