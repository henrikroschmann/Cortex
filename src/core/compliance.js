import fsExtra from "fs-extra";
const { ensureDirSync, existsSync, readdirSync, readFileSync, readJsonSync, writeJsonSync } = fsExtra;
import { basename, dirname, join, resolve } from "path";

function slug(value) {
  return String(value || "contract")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "contract";
}

function titleFromMarkdown(content, fallback) {
  return content.match(/^#\s+(.+)$/m)?.[1]?.trim() || fallback;
}

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};

  const result = {};
  let currentKey = null;
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const listMatch = line.match(/^-\s+(.+)$/);
    if (listMatch && currentKey) {
      result[currentKey] ??= [];
      result[currentKey].push(listMatch[1].trim());
      continue;
    }
    const colonIdx = line.indexOf(":");
    if (colonIdx > 0) {
      currentKey = line.slice(0, colonIdx).trim();
      const value = line.slice(colonIdx + 1).trim();
      result[currentKey] = value ? value.split(",").map(item => item.trim()).filter(Boolean) : [];
    }
  }
  return result;
}

function extractRules(content) {
  const bullets = content
    .split(/\r?\n/)
    .map(line => line.match(/^\s*[-*]\s+(.+)$/)?.[1]?.trim())
    .filter(Boolean);

  const normative = bullets.filter(line => /\b(must|shall|required|cannot|must not|should|enforce|deny)\b/i.test(line));
  return (normative.length ? normative : bullets).slice(0, 12);
}

function readMarkdownContracts(dir, kind) {
  if (!dir || !existsSync(dir)) return [];

  return readdirSync(dir)
    .filter(file => /\.md$/i.test(file))
    .map(file => {
      const fullPath = join(dir, file);
      const content = readFileSync(fullPath, "utf8");
      const frontmatter = parseFrontmatter(content);
      const title = titleFromMarkdown(content, basename(file, ".md"));
      const rules = extractRules(content);
      return {
        id: `${kind}:${slug(basename(file, ".md"))}`,
        kind,
        title,
        source: fullPath,
        detectors: Array.isArray(frontmatter.detectors) ? frontmatter.detectors : [],
        severity: Array.isArray(frontmatter.severity) ? frontmatter.severity[0] : frontmatter.severity,
        rules: rules.length ? rules : [`Review ${title} manually; no machine-checkable normative bullet was detected.`],
        evidenceRequired: true,
      };
    });
}

function loadGraph(graphDir) {
  const dir = resolve(graphDir);
  const nodesPath = join(dir, "nodes.json");
  const edgesPath = join(dir, "edges.json");
  return {
    nodes: existsSync(nodesPath) ? readJsonSync(nodesPath) : [],
    edges: existsSync(edgesPath) ? readJsonSync(edgesPath) : [],
  };
}

function loadArchitectureFacts(graphDir) {
  const factsPath = join(resolve(graphDir), "facts.json");
  return existsSync(factsPath) ? readJsonSync(factsPath) : { facts: [] };
}

function evidenceFromFact(fact, reason) {
  return {
    type: "architecture-fact",
    ref: fact.id,
    file: fact.file,
    line: fact.line ?? null,
    reason,
    confidence: fact.confidence >= 0.8 ? "high" : fact.confidence >= 0.5 ? "medium" : "low",
    metadata: { factType: fact.type, object: fact.object, extractor: fact.extractor },
  };
}

function factText(fact) {
  return JSON.stringify([fact.object, fact.evidenceText, fact.attributes, fact.reason].filter(Boolean)).toLowerCase();
}

function detectorResult(detector, status, evidence, confidence, reason, recommendedAction) {
  return { detector, status, evidence, confidence, reason, recommendedAction };
}

const DETECTORS = {
  "event-publisher-requires-outbox": ({ facts }) => {
    const publishers = facts.filter(fact => fact.type === "event.publish");
    if (publishers.length === 0) {
      return detectorResult("event-publisher-requires-outbox", "unknown", [], 0.2, "No event publisher facts were found.");
    }
    const outbox = facts.find(fact => /outbox/.test(factText(fact)));
    if (outbox) {
      return detectorResult("event-publisher-requires-outbox", "pass", [evidenceFromFact(outbox, "Outbox evidence found near event publishing.")], 0.75, "Event publishing has outbox evidence.");
    }
    return detectorResult(
      "event-publisher-requires-outbox",
      "fail",
      publishers.map(fact => evidenceFromFact(fact, "Event publisher has no matching outbox evidence.")),
      0.72,
      "Event publisher facts exist without outbox evidence.",
      "Add outbox persistence evidence or document an explicit exception."
    );
  },
  "public-api-requires-auth": ({ facts }) => {
    const endpoints = facts.filter(fact => fact.type === "api.endpoint");
    if (endpoints.length === 0) return detectorResult("public-api-requires-auth", "unknown", [], 0.2, "No API endpoint facts were found.");
    const auth = facts.find(fact => /auth|authorize|authenticated|jwt|oauth/.test(factText(fact)));
    if (auth) return detectorResult("public-api-requires-auth", "pass", [evidenceFromFact(auth, "Authentication or authorization evidence found.")], 0.7, "API endpoint has auth-related evidence.");
    return detectorResult("public-api-requires-auth", "fail", endpoints.map(fact => evidenceFromFact(fact, "Endpoint has no auth evidence.")), 0.68, "API endpoints exist without auth evidence.", "Add auth evidence or mark the endpoint as explicitly public.");
  },
  "feature-flag-requires-expiry": ({ facts }) => {
    const flags = facts.filter(fact => fact.type === "feature.flag");
    if (flags.length === 0) return detectorResult("feature-flag-requires-expiry", "unknown", [], 0.2, "No feature flag facts were found.");
    const withExpiry = flags.filter(fact => /expiry|expires|cleanup|remove-by|sunset|\d{4}-\d{2}-\d{2}/.test(factText(fact)));
    if (withExpiry.length === flags.length) return detectorResult("feature-flag-requires-expiry", "pass", withExpiry.map(fact => evidenceFromFact(fact, "Feature flag has expiry or cleanup evidence.")), 0.75, "Feature flags include expiry or cleanup evidence.");
    return detectorResult("feature-flag-requires-expiry", "fail", flags.map(fact => evidenceFromFact(fact, "Feature flag requires expiry or cleanup evidence.")), 0.66, "At least one feature flag lacks expiry or cleanup evidence.", "Add expiry/cleanup metadata for each feature flag.");
  },
  "cross-service-http-call-requires-timeout": ({ facts }) => {
    const external = facts.filter(fact => fact.type === "external.dependency");
    if (external.length === 0) return detectorResult("cross-service-http-call-requires-timeout", "unknown", [], 0.2, "No external dependency facts were found.");
    const timeout = facts.find(fact => /timeout|deadline|retry/.test(factText(fact)));
    if (timeout) return detectorResult("cross-service-http-call-requires-timeout", "pass", [evidenceFromFact(timeout, "Timeout, deadline, or retry evidence found.")], 0.68, "External dependency has resilience configuration evidence.");
    return detectorResult("cross-service-http-call-requires-timeout", "fail", external.map(fact => evidenceFromFact(fact, "External dependency lacks timeout evidence.")), 0.62, "External dependencies exist without timeout evidence.", "Add timeout/deadline configuration evidence for cross-service calls.");
  },
  "consumer-requires-idempotency": ({ facts }) => {
    const subscribers = facts.filter(fact => fact.type === "event.subscribe");
    if (subscribers.length === 0) return detectorResult("consumer-requires-idempotency", "unknown", [], 0.2, "No event subscriber facts were found.");
    const idempotency = facts.find(fact => /idempot|dedupe|inbox|processed/.test(factText(fact)));
    if (idempotency) return detectorResult("consumer-requires-idempotency", "pass", [evidenceFromFact(idempotency, "Idempotency, inbox, or dedupe evidence found.")], 0.72, "Event consumer has idempotency evidence.");
    return detectorResult("consumer-requires-idempotency", "fail", subscribers.map(fact => evidenceFromFact(fact, "Subscriber lacks idempotency evidence.")), 0.68, "Event subscriber facts exist without idempotency evidence.", "Add idempotency/inbox/dedupe evidence for event consumers.");
  },
};

function evidenceForRule(rule, graph) {
  const lowerRule = rule.toLowerCase();
  const evidence = [];

  const candidates = [
    ...graph.nodes.filter(node => lowerRule.includes(String(node.name || "").toLowerCase()) && node.file),
    ...graph.edges.filter(edge => String(edge.type || "").split("-").some(part => lowerRule.includes(part))),
  ].slice(0, 8);

  for (const candidate of candidates) {
    if (candidate.file) {
      evidence.push({
        type: "graph-node",
        ref: candidate.id,
        file: candidate.file,
        reason: `Graph node "${candidate.name || candidate.id}" appears related to the contract rule.`,
        confidence: "medium",
      });
    } else {
      evidence.push({
        type: "graph-edge",
        ref: candidate.id,
        reason: `Graph edge "${candidate.type}" appears related to the contract rule.`,
        confidence: "medium",
      });
    }
  }

  return evidence;
}

function evaluateContract(contract, graph, architectureFacts) {
  const facts = architectureFacts.facts || [];
  const detectorResults = (contract.detectors || []).map(detector => {
    const fn = DETECTORS[detector];
    if (!fn) {
      return detectorResult(detector, "unknown", [], 0.1, `Detector "${detector}" is not registered.`, "Register the detector or remove it from the contract.");
    }
    return fn({ contract, graph, facts });
  });
  const ruleResults = contract.rules.map(rule => {
    const evidence = evidenceForRule(rule, graph);
    return {
      rule,
      status: evidence.length > 0 ? "unknown" : "unknown",
      evidence,
      confidence: evidence.length > 0 ? 0.45 : 0.2,
      recommendedAction: evidence.length > 0
        ? "Review matched evidence manually; first-pass checker does not prove pass/fail."
        : "Add detector-specific contract rules or richer graph evidence before enforcement.",
    };
  });

  return {
    contractId: contract.id,
    kind: contract.kind,
    title: contract.title,
    source: contract.source,
    detectors: contract.detectors || [],
    detector_results: detectorResults,
    status: detectorResults.length === 0
      ? "unknown"
      : detectorResults.some(result => result.status === "fail")
        ? "fail"
        : detectorResults.every(result => result.status === "pass")
          ? "pass"
          : "unknown",
    rules: ruleResults,
  };
}

export function parseArchitectureContracts({ adrDir, nfrDir, outDir = ".cortex/contracts" } = {}) {
  const contracts = [
    ...readMarkdownContracts(adrDir, "adr"),
    ...readMarkdownContracts(nfrDir, "nfr"),
  ];

  ensureDirSync(outDir);
  for (const contract of contracts) {
    writeJsonSync(join(outDir, `${slug(contract.id)}.json`), contract, { spaces: 2 });
  }

  return {
    generatedAtUtc: new Date().toISOString(),
    outDir,
    contracts,
  };
}

export function checkArchitectureCompliance({
  repo = ".",
  adrDir = "docs/decisions",
  nfrDir,
  graphDir,
  contractsDir,
  out = ".cortex/reports/architecture-compliance.json",
} = {}) {
  const repoRoot = resolve(repo);
  const contractRoot = resolve(repoRoot, contractsDir || ".cortex/contracts");
  const parsed = parseArchitectureContracts({
    adrDir: resolve(repoRoot, adrDir),
    nfrDir: nfrDir ? resolve(repoRoot, nfrDir) : null,
    outDir: contractRoot,
  });
  const resolvedGraphDir = graphDir ? resolve(repoRoot, graphDir) : resolve(repoRoot, ".cortex/graph");
  const graph = loadGraph(resolvedGraphDir);
  const architectureFacts = loadArchitectureFacts(resolvedGraphDir);
  const results = parsed.contracts.map(contract => evaluateContract(contract, graph, architectureFacts));
  const detectorResults = results.flatMap(result => result.detector_results || []);
  const report = {
    generatedAtUtc: new Date().toISOString(),
    repo: repoRoot,
    status: results.some(result => result.status === "fail")
      ? "violations_found"
      : results.some(result => result.status === "unknown")
        ? "unknown"
        : "pass",
    contract_discovery: parsed.contracts,
    detector_results: detectorResults,
    manual_review_required: results
      .filter(result => result.status === "unknown")
      .map(result => ({ contractId: result.contractId, reason: "No detector-backed pass/fail result was available." })),
    contracts: results,
    summary: {
      total: results.length,
      pass: results.filter(result => result.status === "pass").length,
      fail: results.filter(result => result.status === "fail").length,
      unknown: results.filter(result => result.status === "unknown").length,
      detectorPass: detectorResults.filter(result => result.status === "pass").length,
      detectorFail: detectorResults.filter(result => result.status === "fail").length,
      detectorUnknown: detectorResults.filter(result => result.status === "unknown").length,
    },
  };

  ensureDirSync(dirname(resolve(repoRoot, out)));
  writeJsonSync(resolve(repoRoot, out), report, { spaces: 2 });
  return report;
}

export default {
  DETECTORS,
  checkArchitectureCompliance,
  parseArchitectureContracts,
};
