import fsExtra from "fs-extra";
const { ensureDirSync, existsSync, readdirSync, readFileSync, readJsonSync, writeJsonSync } = fsExtra;
import { basename, dirname, join, resolve } from "path";
import { DETECTOR_REGISTRY, evaluateDetector } from "./compliance-detectors-v2.js";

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

function detectorResult(detector, status, evidence, confidence, reason, recommendedAction) {
  return { detector, status, evidence, confidence, reason, recommendedAction };
}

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
  const detectorResults = (contract.detectors || []).map(detector => {
    if (!DETECTOR_REGISTRY[detector]) {
      return detectorResult(detector, "unknown", [], 0.1, `Detector "${detector}" is not registered.`, "Register the detector or remove it from the contract.");
    }
    return evaluateDetector(detector, architectureFacts);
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
  DETECTORS: DETECTOR_REGISTRY,
  checkArchitectureCompliance,
  parseArchitectureContracts,
};
