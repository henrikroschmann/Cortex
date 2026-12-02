import { existsSync, readFileSync } from "node:fs";

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function nowMs(clock = Date) {
  return typeof clock.now === "function" ? clock.now() : Date.now();
}

function parseTime(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

function escapeRegex(value) {
  return String(value).replace(/[.+^${}()|[\]\\]/g, "\\$&");
}

function globToRegex(pattern) {
  const normalized = String(pattern || "").replaceAll("\\", "/");
  let source = "";
  for (let index = 0; index < normalized.length; index += 1) {
    const char = normalized[index];
    const next = normalized[index + 1];
    if (char === "*" && next === "*") {
      source += ".*";
      index += 1;
    } else if (char === "*") {
      source += "[^/]*";
    } else {
      source += escapeRegex(char);
    }
  }
  return new RegExp(`^${source}$`);
}

function deniedPathPatterns(token) {
  return asArray(token?.constraints?.denied_paths);
}

function resourceCandidates(resource, invocation = {}) {
  const candidates = new Set();
  const add = value => {
    if (value !== null && value !== undefined && String(value).length > 0) {
      candidates.add(String(value).replaceAll("\\", "/"));
    }
  };

  add(resource);
  add(invocation.resource);
  add(invocation.resourceId);
  add(invocation.nodeId);
  add(invocation.path);
  add(invocation.file);

  if (typeof resource === "string") {
    const normalized = resource.replaceAll("\\", "/");
    add(normalized.replace(/^res:/, ""));
    if (normalized.startsWith("file:")) add(normalized.slice("file:".length));
    if (normalized.startsWith("res:file:")) add(normalized.slice("res:file:".length));
    if (normalized.startsWith("symbol:")) add(normalized.slice("symbol:".length));
    if (normalized.startsWith("res:symbol:")) add(normalized.slice("res:symbol:".length));
  }

  return [...candidates];
}

function matchesPattern(pattern, candidates) {
  const normalizedPattern = String(pattern || "").replaceAll("\\", "/");
  return candidates.some(candidate => (
    candidate === normalizedPattern ||
    globToRegex(normalizedPattern).test(candidate) ||
    globToRegex(normalizedPattern.replace(/^res:/, "")).test(candidate)
  ));
}

function operationAllowed(grantOperation, operation) {
  return grantOperation === "*" || grantOperation === operation;
}

export function loadCapabilityToken(filePath) {
  if (!filePath || !existsSync(filePath)) return null;
  return JSON.parse(readFileSync(filePath, "utf8"));
}

export function validateCapabilityToken(token, clock = Date) {
  if (!token || typeof token !== "object") {
    return { valid: false, code: "missing_capability_token", reason: "missing capability token" };
  }

  for (const field of ["token_id", "actor", "issued_by", "issued_at", "expires_at", "grants"]) {
    if (token[field] === undefined || token[field] === null) {
      return { valid: false, code: "capability_token_missing_field", reason: `capability token missing ${field}` };
    }
  }

  const nonEmptyString = value => typeof value === "string" && value.trim().length > 0;
  if (!["token_id", "actor", "issued_by", "issued_at", "expires_at"].every(field => nonEmptyString(token[field]))) {
    return { valid: false, code: "capability_token_invalid_field", reason: "capability token identity and time fields must be nonempty strings" };
  }
  if (!Array.isArray(token.grants) || token.grants.some(grant =>
    !grant || !nonEmptyString(grant.operation) || !Array.isArray(grant.resources) ||
    !grant.resources.every(nonEmptyString))) {
    return { valid: false, code: "capability_token_invalid_grants", reason: "capability token grants must contain operations and resource arrays" };
  }
  if (token.constraints !== undefined && (!token.constraints || typeof token.constraints !== "object" || Array.isArray(token.constraints))) {
    return { valid: false, code: "capability_token_invalid_constraints", reason: "capability token constraints must be an object" };
  }
  const denied = token.constraints?.denied_paths;
  if (denied !== undefined && (!Array.isArray(denied) || !denied.every(nonEmptyString))) {
    return { valid: false, code: "capability_token_invalid_constraints", reason: "denied_paths must be an array of nonempty strings" };
  }

  for (const [value, field] of [[token.constraints?.allowed_commands, "allowed_commands"], [token.verification_required, "verification_required"]]) {
    if (value !== undefined && (!Array.isArray(value) || !value.every(nonEmptyString))) return { valid: false, code: "capability_token_invalid_constraints", reason: `${field} must be an array of nonempty strings` };
  }
  const expiresAt = parseTime(token.expires_at);
  if (expiresAt === null) return { valid: false, code: "capability_token_invalid_expiry", reason: "capability token expires_at is invalid" };
  if (expiresAt <= nowMs(clock)) return { valid: false, code: "capability_token_expired", reason: "capability token expired" };

  const issuedAt = parseTime(token.issued_at);
  if (issuedAt === null || issuedAt > nowMs(clock) || issuedAt >= expiresAt) return { valid: false, code: "capability_token_invalid_issued_at", reason: "capability token issued_at is invalid or in the future" };

  return { valid: true, code: "capability_token_valid", reason: "valid capability token" };
}

export function createCapabilityAuthorizer({ clock = Date } = {}) {
  return {
    authorize({ actor, operation, resource, token, invocation = {} } = {}) {
      const tokenValidation = validateCapabilityToken(token, clock);
      if (!tokenValidation.valid) {
        return { allowed: false, code: tokenValidation.code, reason: tokenValidation.reason };
      }

      if (actor && token.actor !== actor) {
        return { allowed: false, code: "capability_token_actor_mismatch", reason: "capability token actor mismatch" };
      }

      const candidates = resourceCandidates(resource, invocation);
      for (const deniedPattern of deniedPathPatterns(token)) {
        if (matchesPattern(deniedPattern, candidates)) {
          return { allowed: false, code: "resource_denied_by_policy", reason: "resource denied by policy" };
        }
      }

      const grants = asArray(token.grants);
      const grant = grants.find(item => (
        operationAllowed(item.operation, operation) &&
        asArray(item.resources).some(pattern => matchesPattern(pattern, candidates))
      ));

      if (!grant) {
        return { allowed: false, code: "resource_outside_capability", reason: "resource outside capability" };
      }

      return { allowed: true, code: "authorized_by_capability_token", reason: "authorized by capability token" };
    },
  };
}

export default {
  createCapabilityAuthorizer,
  loadCapabilityToken,
  validateCapabilityToken,
};
