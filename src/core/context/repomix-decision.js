"use strict";

function artifactKey(candidate) {
  if (typeof candidate === "string") return candidate;
  return candidate?.key || null;
}

function isRepomixArtifact(candidate, manifest) {
  const key = artifactKey(candidate);
  if (!key) return false;

  const meta = manifest?.artifacts?.[key] || candidate;
  return meta?.category === "repomix" || key === "repomixCompressed" || key === "repomixFull";
}

function buildRepomixDecision({
  manifest,
  selectedArtifacts = [],
  escalation = null,
  requestedTier = null,
  appliedTier = null,
} = {}) {
  const selectedArtifactsContainRepomix = selectedArtifacts.some(artifact => isRepomixArtifact(artifact, manifest));
  const escalationAvailable = escalation?.available === true;
  const escalationTier = escalationAvailable
    ? escalation?.targetTier || appliedTier || requestedTier || null
    : null;

  let reason = "Current context plan does not require RepoMix.";
  if (selectedArtifactsContainRepomix) {
    reason = "Selected context includes RepoMix artifacts.";
  } else if (escalationAvailable && escalation?.requiresRepomix) {
    reason = "Graph-first context selected; RepoMix remains available only through explicit escalation.";
  } else if (escalationAvailable) {
    reason = "Graph-first context selected; current flow does not require RepoMix.";
  }

  return {
    status: selectedArtifactsContainRepomix ? "required" : "not_required",
    reason,
    selectedArtifactsContainRepomix,
    escalationAvailable,
    escalationTier,
  };
}

function planRequiresRepomix(plan) {
  return plan?.repomixDecision?.status === "required";
}

export {
  buildRepomixDecision,
  isRepomixArtifact,
  planRequiresRepomix,
};

export default {
  buildRepomixDecision,
  isRepomixArtifact,
  planRequiresRepomix,
};
