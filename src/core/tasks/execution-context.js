"use strict";

/**
 * execution-context.js
 * Builds the execution packet sent to the adapter for a given task graph node.
 * Only changes when the packet schema or context gathering strategy changes.
 */

import { getValidationProfile } from "../verification.js";
import { evaluateNodePolicy }   from "../policy-engine.js";

/**
 * Build a complete execution packet for a node that is about to be actioned.
 *
 * @param {{ session, node, context, validationProfile }} params
 *   - session:          Full session state.
 *   - node:             The task graph node to execute.
 *   - context:          Artifact content from loadContext().
 *   - validationProfile Optional profile id; defaults to repo_default.
 * @returns {object}
 */
function buildExecutionPacket({ session, node, context, validationProfile }) {
    const policyEvaluation = evaluateNodePolicy(session, node);
    const profile          = getValidationProfile(validationProfile ?? "repo_default");

    return {
        sessionId: session.id,
        adapter:   session.executionAdapter,
        node: {
            id:              node.id,
            type:            node.type,
            title:           node.title,
            objective:       node.objective,
            status:          node.status,
            allowedActions:  node.allowedActions,
            expectedOutput:  node.expectedOutput,
            retryPolicy:     node.retryPolicy,
        },
        constraints: {
            mode:           session.mode,
            selectedTier:   session.selectedTier,
            selectedSkill:  session.selectedSkill,
            policy:         session.policy,
            policyEvaluation,
        },
        context,
        validationProfile: profile,
    };
}

export { buildExecutionPacket };
