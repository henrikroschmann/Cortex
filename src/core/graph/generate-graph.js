import { createHash } from "crypto";
import { execaSync } from "execa";
import { buildIndexes } from "./build-indexes.js";
import { confidenceFromEvidence, EdgeTypes, GRAPH_VERSION, NodeTypes } from "./schema.js";

function idPart(value) {
  return String(value || "unknown").replaceAll("\\", "/").replace(/\s+/g, " ").trim();
}

function hash(value) {
  return createHash("sha256").update(String(value || "")).digest("hex");
}

function fileNodeId(file) {
  return `file:${idPart(file)}`;
}

function isRepoSourceFile(file) {
  return /\.(cs|js|jsx|ts|tsx|sql)$/i.test(String(file || ""));
}

function tsSymbolId(file, name) {
  return `typescript:${idPart(file)}:${idPart(name)}`;
}

function csharpTypeId(namespaceName, typeName) {
  return `csharp:${[namespaceName, typeName].filter(Boolean).join(".")}`;
}

function csharpDeclarationTypeId(namespaceName, typeName, file, ambiguousTypeIds) {
  const baseId = csharpTypeId(namespaceName, typeName);
  return ambiguousTypeIds.has(baseId) ? `${baseId}@${idPart(file)}` : baseId;
}

function csharpMemberId(typeId, memberName, signature, overloadedMemberKeys) {
  const baseId = `${typeId}.${idPart(memberName)}`;
  return overloadedMemberKeys.has(`${typeId}.${memberName}`) ? `${baseId}#${hash(signature).slice(0, 12)}` : baseId;
}

function memberName(signature) {
  const match = String(signature || "").match(/\s([A-Za-z_][\w]*)\s*\(/);
  return match?.[1] || String(signature || "").split("(")[0].trim();
}

function addUnique(map, item) {
  if (!item?.id || map.has(item.id)) return;
  map.set(item.id, item);
}

function semanticRoleForFacts(facts = []) {
  const sorted = [...facts].sort((a, b) => Number(b.confidence || 0) - Number(a.confidence || 0));
  const fact = sorted[0];
  if (!fact) return { role: "unknown", confidence: 0, tags: [] };

  const role = ({
    entrypoint: "api-endpoint",
    "http-bootstrap": "api-endpoint",
    "route-handler": "request-handler",
    "request-handler": "request-handler",
    "message-consumer": "event-subscriber",
    "message-publisher": "event-publisher",
    service: "service",
    "data-access": "data-access",
    "ui-surface": "ui-surface",
    "ui-component": "ui-component",
    "react-hook": "react-hook",
    page: "page",
    "external-integration": "external-integration",
  })[fact.kind] || fact.kind || "unknown";

  return {
    role,
    confidence: Number(fact.confidence || 0),
    tags: [...new Set(facts.map(item => item.kind).filter(Boolean))],
  };
}

function evidence(type, file, reason, confidence) {
  return [{ type, file, reason, weight: confidence }];
}

function makeEdge(id, type, from, to, evidenceItems, attributes = {}, flags = {}) {
  return {
    id,
    type,
    from,
    to,
    attributes,
    confidence: confidenceFromEvidence(evidenceItems),
    evidence: evidenceItems,
    flags: {
      async: false,
      crossBoundary: false,
      ...flags,
    },
  };
}

function currentCommit(repoRoot) {
  try {
    return execaSync("git", ["-C", repoRoot, "rev-parse", "HEAD"]).stdout.trim();
  } catch {
    return "unknown";
  }
}

export function generateGraph({ repoRoot = process.cwd(), signatures = {}, facts = {}, relations = {} } = {}) {
  const nodes = new Map();
  const edges = new Map();
  const factsByFile = facts.byFile || {};
  const csharpTypeFiles = new Map();
  const csharpTypeMemberNameCounts = new Map();
  const files = new Set([
    ...Object.keys(signatures.typescript || {}).filter(isRepoSourceFile),
    ...Object.keys(signatures.csharp || {}).filter(isRepoSourceFile),
    ...Object.keys(factsByFile).filter(isRepoSourceFile),
  ]);

  for (const relation of relations.relations || []) {
    if (relation.from && isRepoSourceFile(relation.from)) files.add(relation.from);
    if (relation.to && relation.type !== "imports-external" && isRepoSourceFile(relation.to)) files.add(relation.to);
  }

  for (const [file, csharpSig] of Object.entries(signatures.csharp || {})) {
    const namespaceName = csharpSig.namespace || "";
    for (const typeDecl of csharpSig.types || []) {
      const baseTypeId = csharpTypeId(namespaceName, typeDecl.name);
      if (!csharpTypeFiles.has(baseTypeId)) csharpTypeFiles.set(baseTypeId, new Set());
      csharpTypeFiles.get(baseTypeId).add(file);

      const memberCounts = new Map();
      for (const signature of typeDecl.members || []) {
        const name = memberName(signature);
        memberCounts.set(name, (memberCounts.get(name) || 0) + 1);
      }
      for (const [name, count] of memberCounts) {
        if (count <= 1) continue;
        csharpTypeMemberNameCounts.set(`${file}:${baseTypeId}:${name}`, count);
      }
    }
  }
  const ambiguousCsharpTypeIds = new Set(
    [...csharpTypeFiles.entries()]
      .filter(([, filesForType]) => filesForType.size > 1)
      .map(([typeId]) => typeId)
  );

  for (const file of [...files].sort()) {
    addUnique(nodes, {
      id: fileNodeId(file),
      type: NodeTypes.FILE,
      language: file.endsWith(".cs") ? "csharp" : "typescript",
      name: file,
      file,
      version: currentCommit(repoRoot),
      location: { file },
      hashes: { signature: hash(file), body: hash(file) },
      attributes: {},
      semantic: semanticRoleForFacts(factsByFile[file] || []),
    });
  }

  for (const [file, tsSig] of Object.entries(signatures.typescript || {}).sort(([a], [b]) => a.localeCompare(b))) {
    const fileId = fileNodeId(file);
    const semantic = semanticRoleForFacts(factsByFile[file] || []);
    const addSymbol = (name, kind, attributes = {}) => {
      const nodeId = tsSymbolId(file, name);
      addUnique(nodes, {
        id: nodeId,
        type: NodeTypes.SYMBOL,
        symbolKind: kind,
        language: tsSig.language || "typescript",
        name,
        container: fileId,
        file,
        version: currentCommit(repoRoot),
        location: { file },
        hashes: { signature: hash(`${file}:${kind}:${name}`), body: hash(`${file}:${kind}:${name}`) },
        attributes,
        semantic,
      });
      const edgeEvidence = evidence("ast", file, "Symbol belongs to file from TypeScript extractor.", 1);
      const edge = makeEdge(`edge:contains:${fileId}:${nodeId}`, EdgeTypes.CONTAINS, fileId, nodeId, edgeEvidence);
      addUnique(edges, edge);
    };

    for (const fn of tsSig.functions || []) addSymbol(fn.name, "function", fn);
    for (const name of tsSig.components || []) addSymbol(name, "component");
    for (const name of tsSig.hooks || []) addSymbol(name, "hook");
    for (const classDecl of tsSig.classes || []) addSymbol(classDecl.name, "class", classDecl);
  }

  for (const [file, csharpSig] of Object.entries(signatures.csharp || {}).sort(([a], [b]) => a.localeCompare(b))) {
    const fileId = fileNodeId(file);
    const namespaceName = csharpSig.namespace || "";
    const semantic = semanticRoleForFacts(factsByFile[file] || []);
    const localMethodIdsByName = new Map();

    for (const typeDecl of csharpSig.types || []) {
      const baseTypeId = csharpTypeId(namespaceName, typeDecl.name);
      const typeId = csharpDeclarationTypeId(namespaceName, typeDecl.name, file, ambiguousCsharpTypeIds);
      addUnique(nodes, {
        id: typeId,
        type: NodeTypes.SYMBOL,
        symbolKind: typeDecl.kind || "type",
        language: "csharp",
        name: typeDecl.name,
        container: namespaceName || fileId,
        file,
        version: currentCommit(repoRoot),
        location: { file },
        hashes: { signature: hash(`${file}:${typeDecl.name}`), body: hash(`${file}:${typeDecl.name}`) },
        attributes: {
          canonicalId: baseTypeId,
          members: typeDecl.members || [],
          constructors: typeDecl.constructors || [],
          invocations: typeDecl.invocations || [],
        },
        semantic,
      });
      addUnique(edges, makeEdge(
        `edge:contains:${fileId}:${typeId}`,
        EdgeTypes.CONTAINS,
        fileId,
        typeId,
        evidence("ast", file, "Type belongs to file from C# extractor.", 1)
      ));

      for (const signature of typeDecl.members || []) {
        const name = memberName(signature);
        const overloadedMemberKeys = csharpTypeMemberNameCounts.has(`${file}:${baseTypeId}:${name}`)
          ? new Set([`${typeId}.${name}`])
          : new Set();
        const memberId = csharpMemberId(typeId, name, signature, overloadedMemberKeys);
        if (!localMethodIdsByName.has(name)) localMethodIdsByName.set(name, []);
        localMethodIdsByName.get(name).push(memberId);
        addUnique(nodes, {
          id: memberId,
          type: NodeTypes.SYMBOL,
          symbolKind: "method",
          language: "csharp",
          name,
          container: typeId,
          file,
          version: currentCommit(repoRoot),
          location: { file },
          hashes: { signature: hash(signature), body: hash(signature) },
          attributes: { signature },
          semantic,
        });
        addUnique(edges, makeEdge(
          `edge:contains:${fileId}:${memberId}`,
          EdgeTypes.CONTAINS,
          fileId,
          memberId,
          evidence("ast", file, "Public member belongs to file from C# extractor.", 1)
        ));
      }

      for (const invocation of typeDecl.invocations || []) {
        for (const targetId of localMethodIdsByName.get(invocation) || []) {
          if (targetId === typeId) continue;
          addUnique(edges, makeEdge(
            `edge:calls:${typeId}:${targetId}:${hash(`${file}:${typeDecl.name}:${invocation}`).slice(0, 12)}`,
            EdgeTypes.CALLS,
            typeId,
            targetId,
            evidence("ast", file, `C# invocation "${invocation}" matched a public method declaration.`, 0.55)
          ));
        }
      }
    }
  }

  const symbolsByFile = new Map();
  for (const node of nodes.values()) {
    if (node.type !== NodeTypes.SYMBOL || !node.file) continue;
    symbolsByFile.set(node.file, [...(symbolsByFile.get(node.file) || []), node.id]);
  }

  for (const relation of relations.relations || []) {
    if (!relation.from || !relation.to || relation.type === "imports-external") continue;
    const from = fileNodeId(relation.from);
    const to = fileNodeId(relation.to);
    if (!nodes.has(from) || !nodes.has(to)) continue;

    const evidenceItems = [{
      type: relation.type?.startsWith("imports") ? "import" : "fact",
      file: relation.provenance?.file || relation.from,
      reason: relation.provenance?.reason || `Relation ${relation.type} detected.`,
      weight: relation.confidence ?? relation.provenance?.confidence ?? 0.5,
    }];

    addUnique(edges, makeEdge(
      `edge:imports:${from}:${to}`,
      EdgeTypes.IMPORTS,
      from,
      to,
      evidenceItems,
      { sourceType: relation.type },
      { crossBoundary: false }
    ));

    for (const symbolId of symbolsByFile.get(relation.from) || []) {
      addUnique(edges, makeEdge(
        `edge:imports:${symbolId}:${to}`,
        EdgeTypes.IMPORTS,
        symbolId,
        to,
        evidenceItems,
        { sourceType: relation.type, derivedFromFileRelation: true },
        { crossBoundary: false }
      ));
    }
  }

  const nodeList = [...nodes.values()].sort((a, b) => a.id.localeCompare(b.id));
  const edgeList = [...edges.values()].sort((a, b) => a.id.localeCompare(b.id));
  return {
    version: GRAPH_VERSION,
    commit: currentCommit(repoRoot),
    generatedAtUtc: new Date().toISOString(),
    dirty: false,
    dirtyNodes: [],
    nodes: nodeList,
    edges: edgeList,
    indexes: buildIndexes(nodeList, edgeList),
  };
}
