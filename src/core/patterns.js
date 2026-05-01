import fsExtra from "fs-extra";
const { ensureDirSync, existsSync, readJsonSync, writeJsonSync } = fsExtra;
import { dirname, resolve } from "path";

function loadGraph(graphDir) {
  const dir = resolve(graphDir);
  return {
    nodes: existsSync(resolve(dir, "nodes.json")) ? readJsonSync(resolve(dir, "nodes.json")) : [],
    edges: existsSync(resolve(dir, "edges.json")) ? readJsonSync(resolve(dir, "edges.json")) : [],
    facts: existsSync(resolve(dir, "facts.json")) ? readJsonSync(resolve(dir, "facts.json")).facts || [] : [],
  };
}

function writeArtifact(out, value) {
  const target = resolve(out);
  ensureDirSync(dirname(target));
  writeJsonSync(target, value, { spaces: 2 });
  return value;
}

function roleForNode(node) {
  return node.semantic?.role || node.type || "unknown";
}

function evidenceForNode(node) {
  return {
    type: "graph-node",
    ref: node.id,
    file: node.file || node.location?.file || null,
    reason: `Node matched source service or adjacent architectural role "${roleForNode(node)}".`,
    confidence: node.semantic?.confidence >= 0.8 ? "high" : "medium",
  };
}

function confidenceForItems(items = []) {
  if (items.length === 0) return "unknown";
  const values = items.map(item => Number(item.confidence ?? item.semantic?.confidence ?? 0.5));
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return average >= 0.8 ? "high" : average >= 0.55 ? "medium" : "low";
}

function factsByType(facts, type) {
  return facts.filter(fact => fact.type === type).map(fact => ({
    id: fact.id,
    object: fact.object,
    file: fact.file,
    line: fact.line ?? null,
    confidence: fact.confidence,
  }));
}

export function extractPatternPackage({
  sourceService,
  graphDir = ".cortex/graph",
  out = ".cortex/patterns/pattern.json",
} = {}) {
  if (!sourceService) throw new Error("--source-service is required");

  const graph = loadGraph(graphDir);
  const serviceNeedle = String(sourceService).toLowerCase();
  const serviceNodes = graph.nodes.filter(node =>
    String(node.name || node.id).toLowerCase().includes(serviceNeedle)
    || String(node.file || "").toLowerCase().includes(serviceNeedle)
  );
  const serviceIds = new Set(serviceNodes.map(node => node.id));
  const adjacentEdges = graph.edges.filter(edge => serviceIds.has(edge.from) || serviceIds.has(edge.to));
  const adjacentIds = new Set(adjacentEdges.flatMap(edge => [edge.from, edge.to]));
  const participants = graph.nodes.filter(node => serviceIds.has(node.id) || adjacentIds.has(node.id));
  const roles = {};

  for (const node of participants) {
    const role = roleForNode(node);
    roles[role] ??= [];
    roles[role].push({
      id: node.id,
      name: node.name,
      file: node.file || node.location?.file || null,
    });
  }
  const files = [...new Set(participants.map(node => node.file || node.location?.file).filter(Boolean))].sort();
  const relatedFacts = graph.facts.filter(fact => files.includes(fact.file));
  const layers = {
    api: { facts: factsByType(relatedFacts, "api.endpoint"), confidence: confidenceForItems(factsByType(relatedFacts, "api.endpoint")) },
    messaging: {
      facts: [
        ...factsByType(relatedFacts, "event.publish"),
        ...factsByType(relatedFacts, "event.subscribe"),
      ],
      confidence: confidenceForItems(relatedFacts.filter(fact => fact.type.startsWith("event."))),
    },
    persistence: { facts: factsByType(relatedFacts, "data.entity"), confidence: confidenceForItems(factsByType(relatedFacts, "data.entity")) },
    configuration: {
      facts: [
        ...factsByType(relatedFacts, "config.key"),
        ...factsByType(relatedFacts, "feature.flag"),
      ],
      confidence: confidenceForItems(relatedFacts.filter(fact => fact.type === "config.key" || fact.type === "feature.flag")),
    },
    externalDependencies: { facts: factsByType(relatedFacts, "external.dependency"), confidence: confidenceForItems(factsByType(relatedFacts, "external.dependency")) },
  };

  const pattern = {
    patternId: `pattern:${String(sourceService).replace(/[^A-Za-z0-9_.-]+/g, "-").toLowerCase()}.v1`,
    name: `${sourceService} reference pattern`,
    sourceService,
    generatedAtUtc: new Date().toISOString(),
    sourceEvidence: participants.map(evidenceForNode),
    sourceFiles: files,
    roles,
    layers,
    requiredConventions: [
      "Preserve the observed API, domain, persistence, messaging, configuration, and verification roles where present.",
      "Treat missing roles as unknown, not optional, until reviewed against source and team conventions.",
    ],
    replicationInstructions: [
      "Create a service blueprint before generating code.",
      "Map each existing role to either a new file responsibility or an explicit non-applicable decision.",
      "Run impact, contract, and verification checks before implementation.",
    ],
    verificationPlan: [
      "Run repository tests covering the copied roles.",
      "Run architecture compliance checks when ADR/NFR contracts exist.",
      "Review all low-confidence evidence manually.",
    ],
    forbiddenShortcuts: [
      "Do not infer service ownership from names alone when graph evidence is missing.",
      "Do not scaffold code from this package without a reviewed blueprint.",
    ],
  };

  return writeArtifact(out, pattern);
}

export function createServiceBlueprint({
  name,
  fromPattern,
  out = ".cortex/blueprints/service-blueprint.json",
} = {}) {
  if (!name) throw new Error("--name is required");
  if (!fromPattern) throw new Error("--from-pattern is required");

  const pattern = readJsonSync(resolve(fromPattern));
  const roleEntries = Object.entries(pattern.roles || {});
  const layers = pattern.layers || {};
  const layerFacts = layerName => layers[layerName]?.facts || [];
  const blueprint = {
    blueprintId: `service:${String(name).replace(/[^A-Za-z0-9_.-]+/g, "-").toLowerCase()}.v1`,
    name,
    sourcePattern: pattern.patternId,
    generatedAtUtc: new Date().toISOString(),
    scaffoldPlan: roleEntries.map(([role, participants]) => ({
      role,
      sourceParticipants: participants,
      action: "plan_file_or_explicitly_mark_not_applicable",
      confidence: confidenceForItems(participants),
    })),
    filesToCreate: [],
    filesToModify: [],
    interfacesToImplement: [],
    eventsToPublish: layerFacts("messaging").filter(fact => String(fact.id).includes("event.publish")).map(fact => fact.object),
    eventsToSubscribe: layerFacts("messaging").filter(fact => String(fact.id).includes("event.subscribe")).map(fact => fact.object),
    dataEntities: layerFacts("persistence").map(fact => fact.object),
    configurationKeys: layerFacts("configuration").filter(fact => String(fact.id).includes("config.key")).map(fact => fact.object),
    featureFlags: layerFacts("configuration").filter(fact => String(fact.id).includes("feature.flag")).map(fact => fact.object),
    observability: [],
    tests: [],
    adrNfrChecks: [
      "Run cortex compliance check before implementation.",
    ],
    manualReviewRequired: Object.entries(layers)
      .filter(([, layer]) => layer.confidence === "low" || layer.confidence === "unknown")
      .map(([layerName]) => `${layerName} layer has insufficient evidence.`),
    sectionConfidence: Object.fromEntries(Object.entries(layers).map(([layerName, layer]) => [layerName, layer.confidence])),
    contractsAffected: [],
    requiredTests: [
      "Add or update tests for every role carried from the source pattern.",
      "Add contract/compliance verification when architecture contracts are present.",
    ],
    verificationPlan: pattern.verificationPlan || [],
    guardrails: pattern.forbiddenShortcuts || [],
    status: "plan_only",
  };

  return writeArtifact(out, blueprint);
}

export default {
  createServiceBlueprint,
  extractPatternPackage,
};
