import test from "node:test";
import assert from "node:assert/strict";
import { createCapabilityAuthorizer, validateCapabilityToken } from "../../src/core/capabilities/authorizer.js";

const clock = { now: () => Date.parse("2026-06-01T00:00:00Z") };
const token = { token_id: "fixture", actor: "agent:test", issued_by: "human:test",
  issued_at: "2026-05-01T00:00:00Z", expires_at: "2027-01-01T00:00:00Z",
  grants: [{ operation: "read", resources: ["src/**"] }], constraints: { denied_paths: ["src/secret/**"] } };
const authorize = (candidate, resource = "src/file.ts") =>
  createCapabilityAuthorizer({ clock }).authorize({ actor: token.actor, operation: "read", resource, token: candidate });

test("valid grants still allow authorized resources and deny excluded paths", () => {
  assert.equal(authorize(token).allowed, true);
  assert.equal(authorize(token, "src/secret/file.ts").allowed, false);
});
test("malformed grants and denied paths fail closed instead of throwing or disappearing", () => {
  for (const candidate of [
    {...token, grants: [null]}, {...token, grants: [{operation: "read", resources: ["src/**", null]}]},
    {...token, constraints: {denied_paths: "src/secret/**"}}, {...token, constraints: []}
  ]) {
    assert.equal(validateCapabilityToken(candidate, clock).valid, false);
    assert.equal(authorize(candidate).allowed, false);
  }
});
test("future issued tokens and empty identity fields are denied", () => {
  assert.equal(authorize({...token, issued_at: "2026-12-01T00:00:00Z"}).allowed, false);
  assert.equal(authorize({...token, issued_by: ""}).allowed, false);
});
