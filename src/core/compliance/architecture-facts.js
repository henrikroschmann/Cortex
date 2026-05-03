import { createHash } from "crypto";
import {
  csharpMemberId,
  csharpTypeId,
  endpointNodeId,
  eventNodeId,
  fileNodeId,
  tsSymbolId,
} from "../graph/identity.js";

function hash(value) {
  return createHash("sha256").update(String(value || "")).digest("hex").slice(0, 12);
}

function idPart(value) {
  return String(value || "unknown").replaceAll("\\", "/").replace(/\s+/g, " ").trim();
}

function confidence(value, fallback = 0.5) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(1, Math.max(0, number));
}

function evidenceTextForFact(fact) {
  return fact.event?.invocation
    || fact.route?.path
    || fact.config?.key
    || fact.featureFlag?.key
    || fact.dataEntity?.property
    || fact.evidenceText
    || fact.name
    || "";
}

function factTypeForLegacyKind(kind) {
  return ({
    "api-endpoint": "api.endpoint",
    "event-publisher": "event.publish",
    "event-subscriber": "event.subscribe",
    "message-publisher": "event.publish",
    "message-consumer": "event.subscribe",
    "data-entity": "data.entity",
    "config-key": "config.key",
    "feature-flag": "feature.flag",
    "external-integration": "external.dependency",
  })[kind] || null;
}

function objectForFact(fact, type) {
  if (type === "api.endpoint") {
    return fact.route?.method && fact.route?.path
      ? `${fact.route.method} ${fact.route.path}`
      : fact.route?.path || fact.name;
  }
  if (type === "event.publish" || type === "event.subscribe") return fact.event?.name || fact.name;
  if (type === "data.entity") return fact.dataEntity?.entity || fact.name;
  if (type === "config.key") return fact.config?.key || fact.name;
  if (type === "feature.flag") return fact.featureFlag?.key || fact.name;
  if (type === "external.dependency") return fact.name;
  return fact.name;
}

function runtimeObjectForFact(fact, type, object) {
  if (type === "api.endpoint") return endpointNodeId(fact.route?.method, fact.route?.path || object);
  if (type === "event.publish" || type === "event.subscribe") return eventNodeId(object);
  return String(object || "unknown");
}

function subjectForFact(fact, type) {
  if (fact.subjectSymbolId) return fact.subjectSymbolId;
  if (fact.subject) return fact.subject;

  const target = fact.route?.target || fact.event?.sourceMember || fact.sourceMember;
  if (fact.language === "typescript" && (fact.route?.handler || target)) {
    return tsSymbolId(fact.file, fact.route?.handler || target);
  }

  if (fact.language === "csharp" && fact.namespace && fact.typeName) {
    const typeId = csharpTypeId(fact.namespace, fact.typeName);
    if (target && target !== fact.typeName) return csharpMemberId(typeId, target);
    return typeId;
  }

  return fileNodeId(fact.file);
}

function normalizeLegacyFact(fact) {
  const type = factTypeForLegacyKind(fact.kind);
  if (!type) return null;

  const object = objectForFact(fact, type);
  const subject = subjectForFact(fact, type);
  const line = fact.line ?? fact.provenance?.line ?? fact.location?.startLine ?? null;
  const extractor = fact.provenance?.detector || fact.detector || "facts";
  return {
    id: `fact:${type}:${hash(`${fact.file}:${object}:${extractor}:${line ?? ""}`)}`,
    type,
    subject,
    object: String(object || "unknown"),
    displayName: String(object || "unknown"),
    file: fact.file,
    line,
    span: fact.span || null,
    extractor,
    confidence: confidence(fact.confidence ?? fact.provenance?.confidence, 0.5),
    evidenceText: evidenceTextForFact(fact),
    reason: fact.provenance?.reason || `Legacy fact "${fact.kind}" normalized into architecture fact.`,
    attributes: {
      legacyKind: fact.kind,
      runtimeObject: String(object || "unknown"),
      runtimeEntityId: runtimeObjectForFact(fact, type, object),
      subjectKind: subject.startsWith("file:") ? "file" : "symbol",
      route: fact.route || null,
      event: fact.event || null,
      config: fact.config || null,
      featureFlag: fact.featureFlag || null,
      dataEntity: fact.dataEntity || null,
      auth: /auth|authorize|jwt|oauth|permission/i.test(JSON.stringify(fact)),
      tenantId: /tenantid|tenant_id/i.test(JSON.stringify(fact)),
      hasExpiry: /expiry|expires|cleanup|sunset|\d{4}-\d{2}-\d{2}/i.test(JSON.stringify(fact)),
      hasTimeout: /timeout|deadline|retry/i.test(JSON.stringify(fact)),
      hasTransaction: /transaction|unitofwork|savechanges|commit/i.test(JSON.stringify(fact)),
      hasHandler: /handler|processor|consumer/i.test(JSON.stringify(fact)),
      noOutbox: factTypeForLegacyKind(fact.kind) === "event.publish" && !/outbox/i.test(JSON.stringify(fact)),
      noIdempotency: factTypeForLegacyKind(fact.kind) === "event.subscribe" && !/idempot|dedup|inbox|processed/i.test(JSON.stringify(fact)),
    },
  };
}

function normalizeExternalRelation(relation) {
  if (relation.type !== "imports-external") return null;
  return {
    id: `fact:external.dependency:${hash(`${relation.from}:${relation.to}`)}`,
    type: "external.dependency",
    subject: `file:${idPart(relation.from)}`,
    object: String(relation.to || "unknown"),
    file: relation.provenance?.file || relation.from,
    line: relation.provenance?.line ?? null,
    span: null,
    extractor: relation.provenance?.detector || "import-graph",
    confidence: confidence(relation.confidence ?? relation.provenance?.confidence, 0.6),
    evidenceText: relation.to,
    reason: relation.provenance?.reason || "External import relation normalized into architecture fact.",
    attributes: {
      relationType: relation.type,
    },
  };
}

export function normalizeArchitectureFacts({ facts = {}, relations = {} } = {}) {
  const normalized = [];
  const seen = new Set();

  for (const fact of facts.facts || Object.values(facts.byFile || {}).flat()) {
    const item = normalizeLegacyFact(fact);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    normalized.push(item);
  }

  for (const relation of relations.relations || []) {
    const item = normalizeExternalRelation(relation);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    normalized.push(item);
  }

  return {
    version: "architecture-facts-v2",
    generatedAtUtc: new Date().toISOString(),
    facts: normalized.sort((left, right) => left.id.localeCompare(right.id)),
  };
}

export default {
  normalizeArchitectureFacts,
};
