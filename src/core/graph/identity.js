import { createHash } from "crypto";

export function idPart(value) {
  return String(value || "unknown").replaceAll("\\", "/").replace(/\s+/g, " ").trim();
}

export function hashId(value, length = 12) {
  return createHash("sha256").update(String(value || "")).digest("hex").slice(0, length);
}

export function fileNodeId(file) {
  return `file:${idPart(file)}`;
}

export function factNodeId(prefix, file, name) {
  return `${prefix}:${idPart(file)}:${hashId(name)}`;
}

export function tsSymbolId(file, name) {
  return `typescript:${idPart(file)}:${idPart(name)}`;
}

export function csharpTypeId(namespaceName, typeName) {
  return `csharp:${[namespaceName, typeName].filter(Boolean).join(".")}`;
}

export function csharpDeclarationTypeId(namespaceName, typeName, file, ambiguousTypeIds = new Set()) {
  const baseId = csharpTypeId(namespaceName, typeName);
  return ambiguousTypeIds.has(baseId) ? `${baseId}@${idPart(file)}` : baseId;
}

export function csharpMemberId(typeId, memberName, signature = "", overloadedMemberKeys = new Set()) {
  const baseId = `${typeId}.${idPart(memberName)}`;
  return overloadedMemberKeys.has(`${typeId}.${memberName}`) ? `${baseId}#${hashId(signature)}` : baseId;
}

export function endpointNodeId(method, path) {
  if (!method && String(path || "").startsWith("endpoint:")) return idPart(path);
  return `endpoint:${idPart(`${method || "ANY"} ${path || "unknown"}`)}`;
}

export function eventNodeId(name) {
  if (String(name || "").startsWith("event:")) return idPart(name);
  return `event:${idPart(name)}`;
}

export function dataEntityNodeId(name) {
  if (String(name || "").startsWith("data:")) return idPart(name);
  return `data:${idPart(name)}`;
}

export function configNodeId(name) {
  if (String(name || "").startsWith("config:")) return idPart(name);
  return `config:${idPart(name)}`;
}

export function featureFlagNodeId(name) {
  if (String(name || "").startsWith("flag:")) return idPart(name);
  return `flag:${idPart(name)}`;
}

export function externalDependencyNodeId(name) {
  if (String(name || "").startsWith("external:")) return idPart(name);
  return `external:${idPart(name)}`;
}
