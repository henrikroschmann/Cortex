export const RUNTIME_CAPABILITIES = [
  { capability: "repository_analysis", status: "implemented", evidence: ["src/lib/analyze-repo.js", "test/analyze-smoke.test.js"] },
  { capability: "architecture_facts_v2", status: "preview", evidence: ["src/core/architecture-facts.js", "graph/facts.json"] },
  { capability: "graph_impact_analysis", status: "implemented", evidence: ["src/tools/trace-impact/index.js", "test/trace-impact.test.js"] },
  { capability: "capability_gated_context", status: "implemented", evidence: ["src/core/context-pack.js", "test/capability-context.test.js"] },
  { capability: "proposal_lifecycle_artifacts", status: "preview", evidence: ["src/core/proposal.js", "test/proposal.test.js"] },
  { capability: "human_approved_memory", status: "preview", evidence: ["src/core/approved-memory.js", "test/approved-memory.test.js"] },
  { capability: "detector_backed_compliance", status: "preview", evidence: ["src/core/compliance.js"] },
  { capability: "feature_planning", status: "preview", evidence: ["src/core/feature-plan.js"] },
  { capability: "pattern_extraction", status: "preview", evidence: ["src/core/patterns.js"] },
  { capability: "service_blueprints", status: "preview", evidence: ["src/core/patterns.js"] },
  { capability: "production_mcp_runtime", status: "target", evidence: ["README.md"] },
  { capability: "autonomous_patch_enforcement", status: "target", evidence: ["docs/current-state/implemented-vs-target.md"] },
  { capability: "full_shell_tool_enforcement", status: "target", evidence: ["docs/current-state/implemented-vs-target.md"] },
];

export function getCapabilitiesReport() {
  return {
    generatedAtUtc: new Date().toISOString(),
    statuses: {
      implemented: RUNTIME_CAPABILITIES.filter(item => item.status === "implemented").length,
      preview: RUNTIME_CAPABILITIES.filter(item => item.status === "preview").length,
      target: RUNTIME_CAPABILITIES.filter(item => item.status === "target").length,
    },
    capabilities: RUNTIME_CAPABILITIES,
  };
}

export default {
  RUNTIME_CAPABILITIES,
  getCapabilitiesReport,
};
