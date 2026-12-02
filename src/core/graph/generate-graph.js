import { spawnSync } from "child_process";
import { normalizeArchitectureFacts } from "../architecture-facts.js";
import { buildIndexes } from "./build-indexes.js";
import { confidenceFromEvidence, EdgeTypes, GRAPH_VERSION, NodeTypes } from "./schema.js";
import {
  configNodeId,
  csharpDeclarationTypeId,
  csharpMemberId,
  csharpTypeId,
  dataEntityNodeId,
  endpointNodeId,
  eventNodeId,
  externalDependencyNodeId,
  factNodeId,
  featureFlagNodeId,
  fileNodeId,
  hashId,
  tsSymbolId,
} from "./identity.js";

function isRepoSourceFile(file) {
  return /\.(cs|js|jsx|ts|tsx|sql|py|cpp|cc|cxx|h|hpp|hh|hxx)$/i.test(String(file || ""));
}

function languageForFile(file) {
  if (/\.cs$/i.test(file)) return "csharp";
  if (/\.py$/i.test(file)) return "python";
  if (/\.(cpp|cc|cxx|h|hpp|hh|hxx)$/i.test(file)) return "cpp";
  return "typescript";
}

function memberName(signature) {
  const match = String(signature || "").match(/\s([A-Za-z_][\w]*)\s*\(/);
  return match?.[1] || String(signature || "").split("(")[0].trim();
}

function addUnique(map, item) {
  if (!item?.id || map.has(item.id)) return;
  map.set(item.id, item);
}

function hash(value) {
  return hashId(value, 64);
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
    "event-subscriber": "event-subscriber",
    "message-publisher": "event-publisher",
    "event-publisher": "event-publisher",
    service: "service",
    "data-access": "data-access",
    "api-endpoint": "api-endpoint",
    "data-entity": "data-entity",
    "config-key": "config-key",
    "feature-flag": "feature-flag",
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

function evidenceFromFact(fact, type = "fact") {
  return [{
    type,
    file: fact.file,
    line: fact.line ?? fact.provenance?.line ?? fact.location?.startLine ?? null,
    reason: fact.provenance?.reason || `Fact ${fact.kind} detected.`,
    extractor: fact.provenance?.detector || fact.detector || "facts",
    weight: fact.confidence ?? fact.provenance?.confidence ?? 0.5,
  }];
}

function evidenceFromArchitectureFact(fact, type = "fact") {
  return [{
    type,
    file: fact.file,
    line: fact.line ?? null,
    reason: fact.reason,
    extractor: fact.extractor,
    weight: fact.confidence,
    ref: fact.id,
  }];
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
    const result = spawnSync("git", ["-C", repoRoot, "rev-parse", "HEAD"], { encoding: "utf8" });
    return result.status === 0 ? result.stdout.trim() : "unknown";
  } catch {
    return "unknown";
  }
}

export function generateGraph({ repoRoot = process.cwd(), signatures = {}, facts = {}, relations = {}, architectureFacts } = {}) {
  const nodes = new Map();
  const edges = new Map();
  const factsByFile = facts.byFile || {};
  const repoCommit = currentCommit(repoRoot);
  const normalizedArchitectureFacts = architectureFacts?.facts
    ? architectureFacts
    : normalizeArchitectureFacts({ facts, relations });
  const csharpTypeFiles = new Map();
  const csharpTypeMemberNameCounts = new Map();
  const files = new Set([
    ...Object.keys(signatures.typescript || {}).filter(isRepoSourceFile),
    ...Object.keys(signatures.csharp || {}).filter(isRepoSourceFile),
    ...Object.keys(signatures.python || {}).filter(isRepoSourceFile),
    ...Object.keys(signatures.cpp || {}).filter(isRepoSourceFile),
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
      language: languageForFile(file),
      name: file,
      file,
      version: repoCommit,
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
        version: repoCommit,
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
    for (const item of tsSig.classCallables || []) {
      addSymbol(item.name,item.kind,item);
      const node=nodes.get(tsSymbolId(file,item.name));if(node)node.location={file,startLine:item.line};
    }

    for (const httpCall of tsSig.httpCalls || []) {
      const targetId = externalDependencyNodeId(httpCall.target);
      const sourceId = httpCall.sourceFunction ? tsSymbolId(file, httpCall.sourceFunction) : fileId;
      addUnique(nodes, {
        id: targetId,
        type: NodeTypes.EXTERNAL_DEPENDENCY,
        name: httpCall.target,
        version: repoCommit,
        attributes: { url: httpCall.target, invocation: httpCall.invocation },
        semantic: { role: "external-dependency", confidence: 0.78, tags: ["http-call"] },
      });
      addUnique(edges, makeEdge(
        `edge:http-calls:${sourceId}:${targetId}:${hashId(`${file}:${httpCall.target}:${httpCall.line || ""}`)}`,
        EdgeTypes.HTTP_CALLS,
        nodes.has(sourceId) ? sourceId : fileId,
        targetId,
        evidence("ast", file, `HTTP call "${httpCall.invocation}" targets "${httpCall.target}".`, 0.78),
        { invocation: httpCall.invocation, line: httpCall.line || null },
        { crossBoundary: true }
      ));
    }
  }

  for (const [file, pySig] of Object.entries(signatures.python || {}).sort(([a], [b]) => a.localeCompare(b))) {
    const fileId = fileNodeId(file);
    const semantic = semanticRoleForFacts(factsByFile[file] || []);
    const addSymbol = (name, kind, attributes = {}) => {
      const nodeId = tsSymbolId(file, `${kind}:${name}`);
      addUnique(nodes, {
        id: nodeId,
        type: NodeTypes.SYMBOL,
        symbolKind: kind,
        language: "python",
        name,
        container: fileId,
        file,
        version: repoCommit,
        location: { file },
        hashes: { signature: hash(`${file}:${kind}:${name}`), body: hash(`${file}:${kind}:${name}`) },
        attributes,
        semantic,
      });
      addUnique(edges, makeEdge(
        `edge:contains:${fileId}:${nodeId}`,
        EdgeTypes.CONTAINS,
        fileId,
        nodeId,
        evidence("ast", file, "Symbol belongs to file from Python extractor.", 1)
      ));
    };

    for (const fn of pySig.functions || []) addSymbol(fn.name, fn.is_method ? "method" : "function", fn);
    for (const classDecl of pySig.classes || []) addSymbol(classDecl.name, "class", classDecl);
  }

  for (const [file, cppSig] of Object.entries(signatures.cpp || {}).sort(([a], [b]) => a.localeCompare(b))) {
    const fileId = fileNodeId(file);
    const semantic = semanticRoleForFacts(factsByFile[file] || []);
    const addSymbol = (name, kind, attributes = {}) => {
      const nodeId = tsSymbolId(file, `${kind}:${name}`);
      addUnique(nodes, {
        id: nodeId,
        type: NodeTypes.SYMBOL,
        symbolKind: kind,
        language: "cpp",
        name,
        container: fileId,
        file,
        version: repoCommit,
        location: { file },
        hashes: { signature: hash(`${file}:${kind}:${name}`), body: hash(`${file}:${kind}:${name}`) },
        attributes,
        semantic,
      });
      addUnique(edges, makeEdge(
        `edge:contains:${fileId}:${nodeId}`,
        EdgeTypes.CONTAINS,
        fileId,
        nodeId,
        evidence("ast", file, "Symbol belongs to file from C++ extractor.", 1)
      ));
    };

    for (const fn of cppSig.functions || []) addSymbol(fn.name, fn.is_method ? "method" : "function", fn);
    for (const classDecl of cppSig.classes || []) addSymbol(classDecl.name, "class", classDecl);
  }

  for (const fact of normalizedArchitectureFacts.facts || []) {
    const fileId = fact.subject?.startsWith("file:") ? fact.subject : fileNodeId(fact.file);
    const file = fact.file;
    if (!nodes.has(fileId)) continue;

    if (fact.type === "api.endpoint") {
      const route = fact.attributes?.route || {};
      const displayName = fact.displayName || fact.attributes?.runtimeObject || fact.object;
      const nodeId = route.method || route.path
        ? endpointNodeId(route.method, route.path || displayName)
        : factNodeId("endpoint", file, fact.object);
      addUnique(nodes, {
        id: nodeId,
        type: NodeTypes.API_ENDPOINT,
        name: displayName,
        file,
        version: repoCommit,
        location: { file, startLine: fact.line ?? undefined },
        hashes: { signature: hash(`${file}:${fact.object}`), body: hash(JSON.stringify(fact.attributes || fact)) },
        attributes: { route: fact.attributes?.route || {}, architectureFactId: fact.id },
        semantic: { role: "api-endpoint", confidence: fact.confidence, tags: [fact.type] },
      });
      addUnique(edges, makeEdge(`edge:contains:${fileId}:${nodeId}`, EdgeTypes.CONTAINS, fileId, nodeId, evidenceFromArchitectureFact(fact, "route")));
      if (nodes.has(fact.subject) && fact.subject !== fileId) {
        addUnique(edges, makeEdge(
          `edge:http-handles:${fact.subject}:${nodeId}:${hashId(fact.id)}`,
          EdgeTypes.HTTP_HANDLES,
          fact.subject,
          nodeId,
          evidenceFromArchitectureFact(fact, "route"),
          { architectureFactId: fact.id },
          { crossBoundary: false }
        ));
      }
    }

    if (fact.type === "event.publish" || fact.type === "event.subscribe") {
      const displayName = fact.displayName || fact.attributes?.runtimeObject || fact.object;
      const eventId = eventNodeId(fact.object);
      const sourceId = nodes.has(fact.subject) ? fact.subject : fileId;
      addUnique(nodes, {
        id: eventId,
        type: NodeTypes.EVENT,
        name: displayName,
        version: repoCommit,
        attributes: { architectureFactId: fact.id },
        semantic: { role: "event", confidence: fact.confidence, tags: [fact.type] },
      });
      addUnique(edges, makeEdge(
        `edge:${fact.type}:${sourceId}:${eventId}:${hashId(`${file}:${fact.object}:${fact.id}`)}`,
        fact.type === "event.publish" ? EdgeTypes.PUBLISHES : EdgeTypes.SUBSCRIBES,
        sourceId,
        eventId,
        evidenceFromArchitectureFact(fact, "event"),
        { invocation: fact.attributes?.event?.invocation || null, architectureFactId: fact.id },
        { async: true, crossBoundary: false }
      ));
    }

    if (fact.type === "data.entity") {
      const displayName = fact.displayName || fact.attributes?.runtimeObject || fact.object;
      const entityId = dataEntityNodeId(fact.object);
      addUnique(nodes, {
        id: entityId,
        type: NodeTypes.DATA_ENTITY,
        name: displayName,
        file,
        version: repoCommit,
        location: { file, startLine: fact.line ?? undefined },
        attributes: { entity: fact.attributes?.dataEntity || {}, architectureFactId: fact.id },
        semantic: { role: "data-entity", confidence: fact.confidence, tags: [fact.type] },
      });
      addUnique(edges, makeEdge(`edge:owns:${fileId}:${entityId}`, EdgeTypes.OWNS, fileId, entityId, evidenceFromArchitectureFact(fact, "data")));
    }

    if (fact.type === "config.key" || fact.type === "feature.flag") {
      const displayName = fact.displayName || fact.attributes?.runtimeObject || fact.object;
      const nodeType = fact.type === "feature.flag" ? NodeTypes.FEATURE_FLAG : NodeTypes.CONFIG_KEY;
      const nodeId = fact.type === "feature.flag" ? featureFlagNodeId(fact.object) : configNodeId(fact.object);
      addUnique(nodes, {
        id: nodeId,
        type: nodeType,
        name: displayName,
        file,
        version: repoCommit,
        location: { file, startLine: fact.line ?? undefined },
        attributes: { ...(fact.attributes?.featureFlag || fact.attributes?.config || {}), architectureFactId: fact.id },
        semantic: { role: fact.type === "feature.flag" ? "feature-flag" : "config-key", confidence: fact.confidence, tags: [fact.type] },
      });
      addUnique(edges, makeEdge(
        `edge:${fact.type}:${fileId}:${nodeId}:${hash(`${file}:${fact.object}`).slice(0, 12)}`,
        fact.type === "feature.flag" ? EdgeTypes.GUARDED_BY : EdgeTypes.DEPENDS_ON_EXTERNAL,
        fileId,
        nodeId,
        evidenceFromArchitectureFact(fact, "config")
      ));
    }

    if (fact.type === "external.dependency") {
      const displayName = fact.displayName || fact.attributes?.runtimeObject || fact.object;
      const externalId = externalDependencyNodeId(fact.object);
      addUnique(nodes, {
        id: externalId,
        type: NodeTypes.EXTERNAL_DEPENDENCY,
        name: displayName,
        version: repoCommit,
        attributes: { package: fact.object, architectureFactId: fact.id },
        semantic: { role: "external-dependency", confidence: fact.confidence, tags: [fact.type] },
      });
      addUnique(edges, makeEdge(
        `edge:external:${fileId}:${externalId}`,
        EdgeTypes.DEPENDS_ON_EXTERNAL,
        fileId,
        externalId,
        evidenceFromArchitectureFact(fact, "import"),
        { sourceType: "architecture-fact", architectureFactId: fact.id },
        { crossBoundary: true }
      ));
    }
  }

  const csharpCalls = {files:0,total:0,heuristic:0,unresolved:0};
  for (const [file, csharpSig] of Object.entries(signatures.csharp || {}).sort(([a], [b]) => a.localeCompare(b))) {
    csharpCalls.files++;
    const fileId = fileNodeId(file);
    const namespaceName = csharpSig.namespace || "";
    const semantic = semanticRoleForFacts(factsByFile[file] || []);
    for (const typeDecl of csharpSig.types || []) {
      const localMethodIdsByName = new Map();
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
        version: repoCommit,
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
          version: repoCommit,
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

      for (const invocation of (csharpSig.semantic ? [] : typeDecl.invocations || [])) {
        csharpCalls.total++;
        const invocationName = typeof invocation === "string" ? invocation : invocation.name;
        const sources = typeof invocation === "string" || !invocation.sourceMember
          ? [typeId] : localMethodIdsByName.get(invocation.sourceMember) || [];
        const targets = localMethodIdsByName.get(invocationName) || [];
        // Never invent an ID for an unindexed private member or overloaded
        // method. Receiver resolution is still syntactic, not semantic.
        if (sources.length !== 1 || targets.length !== 1 ||
            !nodes.has(sources[0]) || !nodes.has(targets[0])) {
          csharpCalls.unresolved++;
          continue;
        }
        const sourceId=sources[0],targetId=targets[0];
        csharpCalls.heuristic++;
        addUnique(edges, makeEdge(
          `edge:calls:${sourceId}:${targetId}:${hashId(`${file}:${typeDecl.name}:${invocationName}:${invocation.line || ""}`)}`,
          EdgeTypes.CALLS, sourceId, targetId,
          [{type:"naming",file,line:invocation.line??null,reason:"C# syntactic invocation matched a unique local indexed member; receiver not resolved",weight:0.55}],
          {resolution:"csharp-local-name-heuristic"}
        ));
      }
    }
  }

  for (const fact of normalizedArchitectureFacts.facts || []) {
    const file = fact.file;
    const fileId = fileNodeId(file);
    if (!nodes.has(fact.subject) || fact.subject === fileId) continue;

    if (fact.type === "api.endpoint") {
      const route = fact.attributes?.route || {};
      const endpointId = route.method || route.path
        ? endpointNodeId(route.method, route.path || fact.object)
        : factNodeId("endpoint", file, fact.object);
      if (!nodes.has(endpointId)) continue;
      addUnique(edges, makeEdge(
        `edge:http-handles:${fact.subject}:${endpointId}:${hashId(fact.id)}`,
        EdgeTypes.HTTP_HANDLES,
        fact.subject,
        endpointId,
        evidenceFromArchitectureFact(fact, "route"),
        { architectureFactId: fact.id },
        { crossBoundary: false }
      ));
    }

    if (fact.type === "event.publish" || fact.type === "event.subscribe") {
      const eventId = eventNodeId(fact.object);
      if (!nodes.has(eventId)) continue;
      addUnique(edges, makeEdge(
        `edge:${fact.type}:${fact.subject}:${eventId}:${hashId(`${file}:${fact.object}:${fact.id}`)}`,
        fact.type === "event.publish" ? EdgeTypes.PUBLISHES : EdgeTypes.SUBSCRIBES,
        fact.subject,
        eventId,
        evidenceFromArchitectureFact(fact, "event"),
        { invocation: fact.attributes?.event?.invocation || null, architectureFactId: fact.id },
        { async: true, crossBoundary: false }
      ));
    }
  }

  // Semantic methods are keyed by file and compiler documentation identity.
  // Reuse a unique existing public method only when its declaration signature
  // and containing type agree; otherwise keep the exact semantic identity.
  const semanticIds=new Map();
  const csharpSemantic={mode:"disabled",files:0,total:0,internalResolved:0,interfaceDispatch:0,virtualDispatch:0,externalResolved:0,dynamic:0,unsupported:0,unresolved:0};
  const legacyMethods=new Map();
  for(const node of nodes.values()){
    if(node.language!=="csharp"||node.symbolKind!=="method")continue;
    const owner=nodes.get(node.container);
    const key=JSON.stringify([node.file,owner?.attributes?.canonicalId,node.attributes?.signature]);
    const ids=legacyMethods.get(key)||[];ids.push(node.id);legacyMethods.set(key,ids);
  }
  const semanticLegacyCounts=new Map();
  for(const [file,sig] of Object.entries(signatures.csharp||{}))for(const decl of sig.semantic?.declarations||[]){
    const key=JSON.stringify([file,csharpTypeId(decl.namespaceName,decl.typeName),decl.signature]);
    semanticLegacyCounts.set(key,(semanticLegacyCounts.get(key)||0)+1);
  }
  for(const [file,sig] of Object.entries(signatures.csharp||{})){
    if(!["source-only-v1","msbuild-workspace-v1"].includes(sig.semantic?.mode))continue;
    csharpSemantic.mode=sig.semantic.mode;csharpSemantic.files++;
    for(const key of ["total","internalResolved","interfaceDispatch","virtualDispatch","externalResolved","dynamic","unsupported","unresolved"])csharpSemantic[key]+=sig.semantic.coverage[key]||0;
    for(const decl of sig.semantic.declarations||[]){
      const key=JSON.stringify([file,csharpTypeId(decl.namespaceName,decl.typeName),decl.signature]);
      const existing=legacyMethods.get(key)||[];
      const id=existing.length===1&&semanticLegacyCounts.get(key)===1?existing[0]:decl.id;
      semanticIds.set(decl.id,id);
      if(nodes.has(id)){
        const node=nodes.get(id);node.location={file,startLine:decl.line};node.attributes.semanticId=decl.id;
      }else{
        addUnique(nodes,{id,type:NodeTypes.SYMBOL,symbolKind:"method",language:"csharp",name:decl.name,file,version:repoCommit,location:{file,startLine:decl.line},attributes:{semanticId:decl.id,signature:decl.signature},semantic:{role:"unknown",confidence:0,tags:[]}});
        addUnique(edges,makeEdge(`edge:contains:${fileNodeId(file)}:${id}`,EdgeTypes.CONTAINS,fileNodeId(file),id,evidence("typed",file,"Roslyn source declaration",0.9)));
      }
    }
  }
  for(const [file,sig] of Object.entries(signatures.csharp||{}))for(const call of sig.semantic?.calls||[]){
    const from=semanticIds.get(call.source),to=semanticIds.get(call.target);
    if(!from||!to||!nodes.has(from)||!nodes.has(to)){
      const key=call.dispatch==="interface"?"interfaceDispatch":call.dispatch==="virtual"?"virtualDispatch":"internalResolved";
      csharpSemantic[key]--;csharpSemantic.unsupported++;continue;
    }
    addUnique(edges,makeEdge(`edge:calls:${from}:${to}:${hashId(String(call.line))}`,EdgeTypes.CALLS,from,to,[{type:"typed",file,line:call.line,extractor:sig.semantic.mode==="msbuild-workspace-v1"?"roslyn-msbuild":"roslyn-source-only",reason:"Compiler-resolved declaration; runtime dispatch not established",weight:0.9}],{resolution:sig.semantic.mode==="msbuild-workspace-v1"?"roslyn-msbuild":"roslyn-source-only",dispatch:call.dispatch}));
  }

  const symbolsByFile = new Map();
  for (const node of nodes.values()) {
    if (node.type !== NodeTypes.SYMBOL || !node.file) continue;
    symbolsByFile.set(node.file, [...(symbolsByFile.get(node.file) || []), node.id]);
  }

  for (const relation of relations.relations || []) {
    if (!relation.from || !relation.to) continue;
    const from = fileNodeId(relation.from);
    if (!nodes.has(from)) continue;

    const evidenceItems = [{
      type: relation.type?.startsWith("imports") ? "import" : "fact",
      file: relation.provenance?.file || relation.from,
      reason: relation.provenance?.reason || `Relation ${relation.type} detected.`,
      extractor: relation.provenance?.detector || "relations",
      weight: relation.confidence ?? relation.provenance?.confidence ?? 0.5,
    }];

    if (relation.type === "imports-external") {
      continue;
    }

    const to = fileNodeId(relation.to);
    if (!nodes.has(to)) continue;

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

  // Resolve only exact source/target identities after all symbols exist.
  const callCoverage = { files:0,total:0,resolved:0,unresolved:0,internalDirect:0,memberDispatch:0,externalResolved:0,dynamic:0,unsupported:0,unresolvedSymbol:0,unclassified:0 };
  for (const [file, sig] of Object.entries(signatures.typescript || {})) {
    if (!sig.callCoverage) continue;
    callCoverage.files++;
    callCoverage.total += sig.callCoverage.total;
    callCoverage.unresolved += sig.callCoverage.unresolved;
    for(const key of ["externalResolved","dynamic","unsupported","unresolvedSymbol"])callCoverage[key]+=sig.callCoverage[key]||0;
    callCoverage.unclassified+=Math.max(0,sig.callCoverage.unresolved-["externalResolved","dynamic","unsupported","unresolvedSymbol"].reduce((n,k)=>n+(sig.callCoverage[k]||0),0));
    for (const call of sig.resolvedCalls || []) {
      const from = tsSymbolId(file, call.source);
      const to = tsSymbolId(call.targetFile, call.target);
      if (!nodes.has(from) || !nodes.has(to)) { callCoverage.unresolved++;callCoverage.unsupported++;continue; }
      callCoverage.resolved++;
      callCoverage[call.dispatch==="declared-member"?"memberDispatch":"internalDirect"]++;
      addUnique(edges, makeEdge(
        `edge:calls:${from}:${to}:${hashId(String(call.line))}`,
        EdgeTypes.CALLS, from, to,
        [{ type: "typed", file, line: call.line, reason: "TypeScript compiler-selected call declaration; runtime dispatch not established", weight: 0.9 }],
        { line: call.line, resolution: "typescript-signature", dispatch:call.dispatch||"direct" }
      ));
    }
  }

  const nodeList = [...nodes.values()].sort((a, b) => a.id.localeCompare(b.id));
  const allEdges = [...edges.values()];
  const edgeList = allEdges.filter(edge=>nodes.has(edge.from)&&nodes.has(edge.to)).sort((a,b)=>a.id.localeCompare(b.id));
  const droppedDanglingEdges = allEdges.length-edgeList.length;
  return {
    version: GRAPH_VERSION,
    commit: repoCommit,
    generatedAtUtc: new Date().toISOString(),
    dirty: false,
    dirtyNodes: [],
    coverage: { typescriptCalls: callCoverage, csharpCalls, csharpSemantic, droppedDanglingEdges },
    nodes: nodeList,
    edges: edgeList,
    indexes: buildIndexes(nodeList, edgeList),
  };
}
