/**
 * Compliance Detector Registry v2
 * 
 * Each detector declares:
 * - requiresFacts: fact types that must be present for evaluation
 * - passesWhen: conditions that indicate compliance
 * - failsWhen: conditions that indicate non-compliance
 * - unknownWhen: conditions that prevent evaluation
 * - recommendedFix: suggested remediation
 * - confidenceRules: weighted factors for confidence scoring
 */

export const DETECTOR_CATEGORIES = {
  SECURITY: "security",
  RESILIENCE: "resilience",
  ARCHITECTURE: "architecture",
  DATA: "data",
};

export const DETECTOR_REGISTRY = {
  // ============================================================================
  // SECURITY DETECTORS
  // ============================================================================

  "public-api-requires-auth": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.SECURITY,
    description: "Public API endpoints must require authentication",
    requiresFacts: ["api.endpoint"],
    passesWhen: [
      { factType: "api.endpoint", hasAttribute: "auth", weight: 0.4 },
      { factType: "config.key", match: /auth|authorize|jwt|oauth/i, weight: 0.3 },
      { factType: "feature.flag", match: /requireAuth/i, weight: 0.2 },
    ],
    failsWhen: [
      { factType: "api.endpoint", noAttribute: "auth", weight: 0.8 },
    ],
    unknownWhen: [
      { factType: "api.endpoint", count: 0 },
    ],
    recommendedFix: "Add authentication middleware or explicitly mark endpoint as public",
    confidenceRules: [
      { factor: "Auth evidence found", weight: 0.4 },
      { factor: "Config auth settings", weight: 0.3 },
      { factor: "Feature flag auth", weight: 0.2 },
      { factor: "Endpoint explicitly public", weight: 0.1 },
    ],
  },

  "tenant-filter-required": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.SECURITY,
    description: "Multi-tenant resources must have tenant filtering",
    requiresFacts: ["data.entity", "api.endpoint"],
    passesWhen: [
      { factType: "config.key", match: /tenantId|tenant_id|tenantFilter/i, weight: 0.4 },
      { factType: "data.entity", hasAttribute: "tenantId", weight: 0.3 },
    ],
    failsWhen: [
      { factType: "data.entity", noAttribute: "tenantId", weight: 0.7 },
    ],
    unknownWhen: [
      { factType: "data.entity", count: 0 },
    ],
    recommendedFix: "Add tenant ID filtering to data access patterns",
    confidenceRules: [
      { factor: "Tenant config exists", weight: 0.4 },
      { factor: "Entity has tenant field", weight: 0.4 },
      { factor: "Multi-tenant documented", weight: 0.2 },
    ],
  },

  "bff-no-direct-db-write": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.SECURITY,
    description: "BFF (Backend for Frontend) should not write directly to database",
    requiresFacts: ["api.endpoint"],
    passesWhen: [
      { factType: "api.endpoint", pathMatch: /bff|frontend|ui/i, noDataWrite: true, weight: 0.5 },
      { factType: "data.entity", absentIn: "bff", weight: 0.3 },
    ],
    failsWhen: [
      { factType: "data.entity", presentIn: "bff", weight: 0.8 },
    ],
    unknownWhen: [
      { factType: "api.endpoint", count: 0 },
    ],
    recommendedFix: "Route database writes through backend services, not BFF",
    confidenceRules: [
      { factor: "No DB in BFF layer", weight: 0.5 },
      { factor: "Service-to-service calls", weight: 0.3 },
      { factor: "API-only BFF", weight: 0.2 },
    ],
  },

  // ============================================================================
  // RESILIENCE DETECTORS
  // ============================================================================

  "event-publisher-requires-transactional-outbox": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.RESILIENCE,
    description: "Event publishers must use transactional outbox pattern",
    requiresFacts: ["event.publish", "data.write"],
    passesWhen: [
      { factType: "config.key", match: /outbox/i, weight: 0.3 },
      { factType: "data.entity", match: /outbox/i, weight: 0.3 },
      { factType: "event.publish", hasTransaction: true, weight: 0.2 },
    ],
    failsWhen: [
      { factType: "event.publish", noOutbox: true, weight: 0.8 },
    ],
    unknownWhen: [
      { factType: "event.publish", count: 0 },
      { factType: "data.write", count: 0 },
    ],
    recommendedFix: "Implement transactional outbox: write event to outbox table in same transaction as domain data, then dispatch asynchronously",
    confidenceRules: [
      { factor: "Outbox table exists", weight: 0.3 },
      { factor: "Outbox config exists", weight: 0.2 },
      { factor: "Transaction boundary visible", weight: 0.3 },
      { factor: "Dispatcher evidence", weight: 0.2 },
    ],
  },

  "consumer-idempotency-required": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.RESILIENCE,
    description: "Event consumers must handle idempotency",
    requiresFacts: ["event.subscribe"],
    passesWhen: [
      { factType: "config.key", match: /idempotency|dedup/i, weight: 0.3 },
      { factType: "data.entity", match: /idempoten/i, weight: 0.3 },
    ],
    failsWhen: [
      { factType: "event.subscribe", noIdempotency: true, weight: 0.7 },
    ],
    unknownWhen: [
      { factType: "event.subscribe", count: 0 },
    ],
    recommendedFix: "Add idempotency keys to event handling: check for processed events before applying side effects",
    confidenceRules: [
      { factor: "Idempotency config", weight: 0.3 },
      { factor: "Dedup table/entity", weight: 0.3 },
      { factor: "Event processing check", weight: 0.4 },
    ],
  },

  "cross-service-call-timeout-required": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.RESILIENCE,
    description: "Cross-service HTTP calls must have timeout configuration",
    requiresFacts: ["external.dependency"],
    passesWhen: [
      { factType: "config.key", match: /timeout|deadline/i, weight: 0.4 },
      { factType: "external.dependency", hasTimeout: true, weight: 0.3 },
    ],
    failsWhen: [
      { factType: "external.dependency", noTimeout: true, weight: 0.7 },
    ],
    unknownWhen: [
      { factType: "external.dependency", count: 0 },
    ],
    recommendedFix: "Add timeout and retry configuration for all cross-service calls",
    confidenceRules: [
      { factor: "Timeout config exists", weight: 0.4 },
      { factor: "Retry config exists", weight: 0.3 },
      { factor: "Deadline handling", weight: 0.3 },
    ],
  },

  "event-subscription-requires-handler": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.RESILIENCE,
    description: "Event subscriptions must have explicit handlers",
    requiresFacts: ["event.subscribe"],
    passesWhen: [
      { factType: "event.subscribe", hasHandler: true, weight: 0.6 },
      { factType: "config.key", match: /handler|processor/i, weight: 0.3 },
    ],
    failsWhen: [
      { factType: "event.subscribe", noHandler: true, weight: 0.7 },
    ],
    unknownWhen: [
      { factType: "event.subscribe", count: 0 },
    ],
    recommendedFix: "Ensure each event subscription has a dedicated handler with error handling",
    confidenceRules: [
      { factor: "Handler found", weight: 0.6 },
      { factor: "Handler config", weight: 0.3 },
      { factor: "Error handling", weight: 0.1 },
    ],
  },

  // ============================================================================
  // ARCHITECTURE DETECTORS
  // ============================================================================

  "service-no-ui-dependency": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.ARCHITECTURE,
    description: "Backend services should not have UI dependencies",
    requiresFacts: ["api.endpoint"],
    passesWhen: [
      { factType: "external.dependency", noUiPackage: true, weight: 0.5 },
      { factType: "api.endpoint", noUiResponse: true, weight: 0.3 },
    ],
    failsWhen: [
      { factType: "external.dependency", match: /ui|react|vue|angular/i, weight: 0.8 },
    ],
    unknownWhen: [
      { factType: "api.endpoint", count: 0 },
    ],
    recommendedFix: "Remove UI packages from backend services; keep UI in separate frontend project",
    confidenceRules: [
      { factor: "No UI packages", weight: 0.5 },
      { factor: "API-only responses", weight: 0.3 },
      { factor: "Service isolation", weight: 0.2 },
    ],
  },

  "repository-no-http-call": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.ARCHITECTURE,
    description: "Repository layer should not make HTTP calls",
    requiresFacts: ["data.entity"],
    passesWhen: [
      { factType: "data.entity", noHttpInRepo: true, weight: 0.5 },
      { factType: "external.dependency", absentIn: "repository", weight: 0.3 },
    ],
    failsWhen: [
      { factType: "external.dependency", presentIn: "repository", weight: 0.8 },
    ],
    unknownWhen: [
      { factType: "data.entity", count: 0 },
    ],
    recommendedFix: "Move HTTP calls to service layer; repositories should only handle data access",
    confidenceRules: [
      { factor: "No HTTP in repo", weight: 0.5 },
      { factor: "Data-only methods", weight: 0.3 },
      { factor: "Clean separation", weight: 0.2 },
    ],
  },

  "controller-no-business-logic": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.ARCHITECTURE,
    description: "Controllers should delegate to services, not contain business logic",
    requiresFacts: ["api.endpoint"],
    passesWhen: [
      { factType: "api.endpoint", delegatesToService: true, weight: 0.5 },
      { factType: "config.key", match: /service|usecase/i, weight: 0.3 },
    ],
    failsWhen: [
      { factType: "api.endpoint", hasBusinessLogic: true, weight: 0.7 },
    ],
    unknownWhen: [
      { factType: "api.endpoint", count: 0 },
    ],
    recommendedFix: "Move business logic to domain services; controllers should only handle HTTP concerns",
    confidenceRules: [
      { factor: "Service delegation", weight: 0.5 },
      { factor: "Thin controller", weight: 0.3 },
      { factor: "No domain in controller", weight: 0.2 },
    ],
  },

  "feature-flag-requires-expiry": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.ARCHITECTURE,
    description: "Feature flags must have expiry/cleanup metadata",
    requiresFacts: ["feature.flag"],
    passesWhen: [
      { factType: "feature.flag", hasExpiry: true, weight: 0.5 },
      { factType: "config.key", match: /expiry|expires|cleanup|sunset/i, weight: 0.3 },
    ],
    failsWhen: [
      { factType: "feature.flag", noExpiry: true, weight: 0.7 },
    ],
    unknownWhen: [
      { factType: "feature.flag", count: 0 },
    ],
    recommendedFix: "Add expiry date or cleanup milestone to each feature flag; schedule removal",
    confidenceRules: [
      { factor: "Expiry metadata", weight: 0.5 },
      { factor: "Cleanup config", weight: 0.3 },
      { factor: "Sunset date", weight: 0.2 },
    ],
  },

  // ============================================================================
  // DATA DETECTORS
  // ============================================================================

  "event-publisher-requires-outbox": {
    version: "2.0.0",
    category: DETECTOR_CATEGORIES.DATA,
    description: "Legacy alias for event-publisher-requires-transactional-outbox",
    requiresFacts: ["event.publish"],
    passesWhen: [
      { factType: "config.key", match: /outbox/i, weight: 0.4 },
      { factType: "data.entity", match: /outbox/i, weight: 0.4 },
    ],
    failsWhen: [
      { factType: "event.publish", noOutbox: true, weight: 0.8 },
    ],
    unknownWhen: [
      { factType: "event.publish", count: 0 },
    ],
    recommendedFix: "Implement transactional outbox pattern for reliable event publishing",
    confidenceRules: [
      { factor: "Outbox evidence", weight: 0.8 },
      { factor: "Event publishing", weight: 0.2 },
    ],
  },
};

/**
 * Evaluate a detector against architecture facts
 * @param {string} detectorId - Detector identifier
 * @param {Object} facts - Architecture facts { facts: [] }
 * @returns {Object} Detector result with confidence breakdown
 */
export function evaluateDetector(detectorId, facts = { facts: [] }) {
  const detector = DETECTOR_REGISTRY[detectorId];
  if (!detector) {
    return {
      detector: detectorId,
      status: "unknown",
      confidence: 0,
      reason: `Detector "${detectorId}" not found in registry`,
      evidence: [],
      confidenceBreakdown: [],
    };
  }

  const factList = facts.facts || [];
  const evidence = [];
  const confidenceBreakdown = [];
  let totalScore = 0;
  let totalWeight = 0;

  const hasRequiredFacts = detector.requiresFacts.some(factType =>
    factList.some(f => f.type === factType)
  );

  if (!hasRequiredFacts) {
    return {
      detector: detectorId,
      version: detector.version,
      category: detector.category,
      status: "unknown",
      confidence: 0.2,
      reason: `Required facts (${detector.requiresFacts.join(", ")}) not found`,
      evidence: [],
      confidenceBreakdown: [],
      recommendedFix: detector.recommendedFix,
    };
  }

  for (const condition of detector.passesWhen || []) {
    const matchingFacts = factList.filter(f => {
      if (condition.factType && f.type !== condition.factType) return false;
      const searchText = JSON.stringify([f.object, f.evidenceText, f.attributes, f.reason].filter(Boolean)).toLowerCase();
      if (condition.match) {
        return condition.match.test(searchText);
      }
      if (condition.hasAttribute) {
        return Boolean(f.attributes?.[condition.hasAttribute]) || searchText.includes(String(condition.hasAttribute).toLowerCase());
      }
      if (condition.noDataWrite) {
        return !/write|save|insert|update|delete|dbcontext|repository/i.test(searchText);
      }
      if (condition.absentIn) {
        return !String(f.file || "").toLowerCase().includes(String(condition.absentIn).toLowerCase());
      }
      if (condition.noUiPackage) {
        return !/react|vue|angular|ui/i.test(searchText);
      }
      if (condition.noUiResponse) {
        return !/html|view|component|page/i.test(searchText);
      }
      if (condition.noHttpInRepo) {
        return !/http|fetch|axios|refit|grpc/i.test(searchText) || !/repo|repository/i.test(String(f.file || ""));
      }
      if (condition.delegatesToService) {
        return /service|usecase|handler/i.test(searchText);
      }
      if (condition.hasTransaction) {
        return /transaction|unitofwork|savechanges|commit/i.test(searchText);
      }
      if (condition.hasTimeout) {
        return /timeout|deadline|retry/i.test(searchText);
      }
      if (condition.hasHandler) {
        return /handler|subscribe|consumer|processor/i.test(searchText);
      }
      return true;
    });

    if (matchingFacts.length > 0) {
      evidence.push(...matchingFacts.slice(0, 3).map(f => ({
        type: "architecture-fact",
        ref: f.id,
        file: f.file,
        line: f.line,
        reason: `Matched pass condition for ${detectorId}`,
      })));

      const score = condition.weight || 0.5;
      totalScore += score;
      totalWeight += score;

      confidenceBreakdown.push({
        factor: condition.factor || "Pass condition met",
        weight: score,
        matched: true,
        matchedFacts: matchingFacts.slice(0, 2).map(f => f.id),
      });
    }
  }

  const failConditions = detector.failsWhen || [];
  for (const condition of failConditions) {
    const matchingFacts = factList.filter(f => {
      if (condition.factType && f.type !== condition.factType) return false;
      const searchText = JSON.stringify([f.object, f.evidenceText, f.attributes, f.reason].filter(Boolean)).toLowerCase();
      if (condition.noAttribute) {
        return !f.attributes?.[condition.noAttribute] && !searchText.includes(String(condition.noAttribute).toLowerCase());
      }
      if (condition.noOutbox) {
        return f.type === "event.publish" && !factList.some(f2 =>
          /outbox/i.test(JSON.stringify([f2.object, f2.evidenceText, f2.attributes, f2.reason].filter(Boolean)))
        );
      }
      if (condition.noIdempotency) {
        return f.type === "event.subscribe" && !factList.some(f2 =>
          /idempot|dedup|inbox|processed/i.test(JSON.stringify([f2.object, f2.evidenceText, f2.attributes, f2.reason].filter(Boolean)))
        );
      }
      if (condition.noTimeout) {
        return f.type === "external.dependency" && !/timeout|deadline|retry/i.test(searchText);
      }
      if (condition.noHandler) {
        return f.type === "event.subscribe" && !/handler|processor|consumer/i.test(searchText);
      }
      if (condition.noExpiry) {
        return f.type === "feature.flag" && !/expiry|expires|cleanup|sunset|\d{4}-\d{2}-\d{2}/i.test(searchText);
      }
      if (condition.presentIn) {
        return String(f.file || "").toLowerCase().includes(String(condition.presentIn).toLowerCase());
      }
      if (condition.match) {
        return condition.match.test(searchText);
      }
      return false;
    });

    if (matchingFacts.length > 0) {
      evidence.push(...matchingFacts.slice(0, 2).map(f => ({
        type: "architecture-fact",
        ref: f.id,
        file: f.file,
        line: f.line,
        reason: `Matched fail condition for ${detectorId}`,
      })));

      // High failure reduces confidence
      totalScore -= condition.weight || 0.5;
      totalWeight += condition.weight || 0.5;

      confidenceBreakdown.push({
        factor: condition.factor || "Fail condition met",
        weight: -(condition.weight || 0.5),
        matched: true,
        matchedFacts: matchingFacts.slice(0, 2).map(f => f.id),
      });
    }
  }

  const confidence = totalWeight > 0 ? Math.max(0, Math.min(1, totalScore / totalWeight)) : 0.5;

  let status = "unknown";
  if (confidence >= 0.7) status = "pass";
  else if (confidence <= 0.3) status = "fail";
  else status = "unknown";

  return {
    detector: detectorId,
    version: detector.version,
    category: detector.category,
    description: detector.description,
    status,
    confidence: Math.round(confidence * 100) / 100,
    reason: status === "pass" 
      ? "Detector conditions satisfied" 
      : status === "fail"
        ? "Detector conditions not satisfied"
        : "Insufficient evidence to determine",
    evidence: evidence.slice(0, 10),
    confidenceBreakdown,
    recommendedFix: detector.recommendedFix,
  };
}

/**
 * Run all detectors or a subset
 * @param {Object} options - Run options
 * @returns {Object} Detector results
 */
export function runDetectors({
  facts,
  detectorIds,
  category,
} = {}) {
  const results = [];
  const allDetectorIds = detectorIds || Object.keys(DETECTOR_REGISTRY);

  for (const detectorId of allDetectorIds) {
    // Filter by category if specified
    if (category && DETECTOR_REGISTRY[detectorId]?.category !== category) {
      continue;
    }

    const result = evaluateDetector(detectorId, facts);
    results.push(result);
  }

  // Summary
  const passed = results.filter(r => r.status === "pass").length;
  const failed = results.filter(r => r.status === "fail").length;
  const unknown = results.filter(r => r.status === "unknown").length;

  return {
    version: "detector-registry-v2",
    generatedAtUtc: new Date().toISOString(),
    summary: {
      total: results.length,
      passed,
      failed,
      unknown,
    },
    results,
  };
}

export default {
  DETECTOR_REGISTRY,
  DETECTOR_CATEGORIES,
  evaluateDetector,
  runDetectors,
};
