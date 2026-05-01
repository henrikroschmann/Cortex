import fsExtra from "fs-extra";
const { ensureDirSync, existsSync, readJsonSync, readdirSync, writeJsonSync } = fsExtra;
import { dirname, join, resolve } from "path";

function loadGraph(graphDir) {
  const dir = resolve(graphDir);
  return {
    nodes: existsSync(resolve(dir, "nodes.json")) ? readJsonSync(resolve(dir, "nodes.json")) : [],
    edges: existsSync(resolve(dir, "edges.json")) ? readJsonSync(resolve(dir, "edges.json")) : [],
    facts: existsSync(resolve(dir, "facts.json")) ? readJsonSync(resolve(dir, "facts.json")).facts || [] : [],
  };
}

function writeArtifact(out, value) {
  const target = resolve(out);
  ensureDirSync(dirname(target));
  writeJsonSync(target, value, { spaces: 2 });
  return value;
}

function roleForNode(node) {
  return node.semantic?.role || node.type || "unknown";
}

function evidenceForNode(node) {
  return {
    type: "graph-node",
    ref: node.id,
    file: node.file || node.location?.file || null,
    reason: `Node matched source service or adjacent architectural role "${roleForNode(node)}".`,
    confidence: node.semantic?.confidence >= 0.8 ? "high" : "medium",
  };
}

function confidenceForItems(items = []) {
  if (items.length === 0) return "unknown";
  const values = items.map(item => Number(item.confidence ?? item.semantic?.confidence ?? 0.5));
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return average >= 0.8 ? "high" : average >= 0.55 ? "medium" : "low";
}

function factsByType(facts, type) {
  return facts.filter(fact => fact.type === type).map(fact => ({
    id: fact.id,
    object: fact.object,
    file: fact.file,
    line: fact.line ?? null,
    confidence: fact.confidence,
  }));
}

/**
 * Generate template files for a new service based on the pattern
 * @param {Object} pattern - Pattern package
 * @param {string} targetService - Target service name
 * @returns {Array} Template files
 */
function generateTemplateFiles(pattern, targetService) {
  const templates = [];
  const files = pattern.sourceFiles || [];
  const roles = pattern.roles || {};

  // Common template patterns for different file types
  const templatePatterns = {
    controller: `src/{{TargetService}}/{{TargetService}}Controller.cs`,
    service: `src/{{TargetService}}/{{TargetService}}Service.cs`,
    repository: `src/{{TargetService}}/{{TargetService}}Repository.cs`,
    dbcontext: `src/{{TargetService}}/{{TargetService}}DbContext.cs`,
    interface: `src/{{TargetService}}/Interfaces/I{{TargetService}}Service.cs`,
    model: `src/{{TargetService}}/Models/{{TargetService}}Model.cs`,
    dto: `src/{{TargetService}}/DTOs/{{TargetService}}DTO.cs`,
    event: `src/{{TargetService}}/Events/{{TargetService}}Event.cs`,
    handler: `src/{{TargetService}}/Handlers/{{TargetService}}EventHandler.cs`,
    config: `src/{{TargetService}}/{{TargetService}}Config.cs`,
    test: `test/{{TargetService}}.Test/{{TargetService}}ServiceTests.cs`,
    integrationTest: `test/{{TargetService}}.IntegrationTest/{{TargetService}}IntegrationTests.cs`,
  };

  // Map roles to template files
  for (const [role, participants] of Object.entries(roles)) {
    const roleLower = role.toLowerCase();
    
    if (roleLower.includes("controller") || roleLower.includes("endpoint") || roleLower.includes("api")) {
      templates.push({
        template: templatePatterns.controller,
        role,
        description: `API controller for ${targetService}`,
        priority: "high",
      });
    } else if (roleLower.includes("service") || roleLower.includes("domain")) {
      templates.push({
        template: templatePatterns.service,
        role,
        description: `Domain service for ${targetService}`,
        priority: "high",
      });
      templates.push({
        template: templatePatterns.interface,
        role,
        description: `Service interface for ${targetService}`,
        priority: "high",
      });
    } else if (roleLower.includes("repository") || roleLower.includes("data")) {
      templates.push({
        template: templatePatterns.repository,
        role,
        description: `Repository for ${targetService}`,
        priority: "medium",
      });
      templates.push({
        template: templatePatterns.dbcontext,
        role,
        description: `DbContext for ${targetService}`,
        priority: "medium",
      });
    } else if (roleLower.includes("event") || roleLower.includes("messaging")) {
      templates.push({
        template: templatePatterns.event,
        role,
        description: `Event definitions for ${targetService}`,
        priority: "medium",
      });
      templates.push({
        template: templatePatterns.handler,
        role,
        description: `Event handler for ${targetService}`,
        priority: "medium",
      });
    } else if (roleLower.includes("config") || roleLower.includes("configuration")) {
      templates.push({
        template: templatePatterns.config,
        role,
        description: `Configuration for ${targetService}`,
        priority: "low",
      });
    }
  }

  // Always add test template
  templates.push({
    template: templatePatterns.test,
    role: "test",
    description: `Unit tests for ${targetService}`,
    priority: "high",
  });

  return templates;
}

/**
 * Generate role mappings from source to target
 * @param {Object} pattern - Pattern package
 * @param {string} targetService - Target service name
 * @returns {Array} Role mappings
 */
function generateRoleMappings(pattern, targetService) {
  const mappings = [];
  const roles = pattern.roles || {};

  for (const [role, participants] of Object.entries(roles)) {
    const targetFile = role.toLowerCase().includes("controller")
      ? `{{TargetService}}Controller.cs`
      : role.toLowerCase().includes("service")
        ? `{{TargetService}}Service.cs`
        : role.toLowerCase().includes("repository")
          ? `{{TargetService}}Repository.cs`
          : role.toLowerCase().includes("event")
            ? `{{TargetService}}Event.cs`
            : `${role}.cs`;

    mappings.push({
      sourceRole: role,
      targetFile,
      responsibility: getResponsibilityForRole(role),
      participants: participants.length,
    });
  }

  return mappings;
}

function getResponsibilityForRole(role) {
  const roleLower = role.toLowerCase();
  if (roleLower.includes("controller") || roleLower.includes("endpoint")) {
    return "HTTP API surface - handle requests/responses";
  } else if (roleLower.includes("service") || roleLower.includes("domain")) {
    return "Business logic - orchestrate domain operations";
  } else if (roleLower.includes("repository")) {
    return "Data access - abstract database operations";
  } else if (roleLower.includes("event") || roleLower.includes("messaging")) {
    return "Event publishing/subscribing - async communication";
  } else if (roleLower.includes("config")) {
    return "Configuration - manage settings";
  } else if (roleLower.includes("entity")) {
    return "Domain entities - represent business concepts";
  }
  return "Review and assign responsibility";
}

/**
 * Identify required interfaces from the pattern
 * @param {Object} pattern - Pattern package
 * @returns {Array} Required interfaces
 */
function identifyRequiredInterfaces(pattern) {
  const interfaces = [];
  const layers = pattern.layers || {};

  // From API layer
  const apiFacts = layers.api?.facts || [];
  for (const fact of apiFacts) {
    interfaces.push({
      name: `I${fact.object}Service`,
      layer: "api",
      source: fact.file,
    });
  }

  // From messaging layer
  const messagingFacts = [...(layers.messaging?.facts || [])];
  for (const fact of messagingFacts) {
    if (fact.id?.includes("publish")) {
      interfaces.push({
        name: `I${fact.object}Publisher`,
        layer: "messaging",
        source: fact.file,
      });
    } else if (fact.id?.includes("subscribe")) {
      interfaces.push({
        name: `I${fact.object}Handler`,
        layer: "messaging",
        source: fact.file,
      });
    }
  }

  // From persistence layer
  const persistenceFacts = layers.persistence?.facts || [];
  for (const fact of persistenceFacts) {
    interfaces.push({
      name: `I${fact.object}Repository`,
      layer: "persistence",
      source: fact.file,
    });
  }

  return interfaces;
}

/**
 * Identify required tests from the pattern
 * @param {Object} pattern - Pattern package
 * @returns {Array} Required tests
 */
function identifyRequiredTests(pattern) {
  const tests = [];
  const roles = pattern.roles || {};

  for (const [role, participants] of Object.entries(roles)) {
    const roleLower = role.toLowerCase();

    if (roleLower.includes("controller") || roleLower.includes("endpoint")) {
      tests.push({
        type: "controller-test",
        description: `API endpoint tests for ${role}`,
        coverage: "HTTP status, request/response serialization",
        priority: "high",
      });
    } else if (roleLower.includes("service") || roleLower.includes("domain")) {
      tests.push({
        type: "service-unit-test",
        description: `Unit tests for ${role}`,
        coverage: "Business logic, edge cases, error handling",
        priority: "high",
      });
    } else if (roleLower.includes("repository")) {
      tests.push({
        type: "repository-test",
        description: `Data access tests for ${role}`,
        coverage: "CRUD operations, queries",
        priority: "medium",
      });
    } else if (roleLower.includes("event") || roleLower.includes("messaging")) {
      tests.push({
        type: "event-handler-test",
        description: `Event handling tests for ${role}`,
        coverage: "Event processing, idempotency",
        priority: "medium",
      });
    }
  }

  // Always add integration test
  tests.push({
    type: "integration-test",
    description: "End-to-end integration tests",
    coverage: "Full request/response flow, database",
    priority: "high",
  });

  return tests;
}

/**
 * Identify contract checks required for the pattern
 * @param {Object} pattern - Pattern package
 * @returns {Array} Contract checks
 */
function identifyContractChecks(pattern) {
  const checks = [];
  const layers = pattern.layers || {};

  // Check API layer for auth requirements
  if (layers.api?.facts?.length > 0) {
    checks.push({
      contract: "public-api-requires-auth",
      detector: "public-api-requires-auth",
      required: true,
      reason: "API endpoints detected - auth required",
    });
  }

  // Check messaging layer for outbox requirements
  if (layers.messaging?.facts?.some(f => f.id?.includes("publish"))) {
    checks.push({
      contract: "event-publisher-requires-outbox",
      detector: "event-publisher-requires-transactional-outbox",
      required: true,
      reason: "Event publishers detected - outbox pattern required",
    });
  }

  // Check configuration layer for feature flag requirements
  if (layers.configuration?.facts?.some(f => f.id?.includes("feature.flag"))) {
    checks.push({
      contract: "feature-flag-requires-expiry",
      detector: "feature-flag-requires-expiry",
      required: true,
      reason: "Feature flags detected - expiry required",
    });
  }

  // Check external dependencies for timeout requirements
  if (layers.externalDependencies?.facts?.length > 0) {
    checks.push({
      contract: "cross-service-call-timeout-required",
      detector: "cross-service-call-timeout-required",
      required: true,
      reason: "External dependencies detected - timeout required",
    });
  }

  return checks;
}

export function extractPatternPackage({
  sourceService,
  targetService,
  graphDir = ".cortex/graph",
  out = ".cortex/patterns/pattern.json",
} = {}) {
  if (!sourceService) throw new Error("--source-service is required");

  const graph = loadGraph(graphDir);
  const serviceNeedle = String(sourceService).toLowerCase();
  const serviceNodes = graph.nodes.filter(node =>
    String(node.name || node.id).toLowerCase().includes(serviceNeedle)
    || String(node.file || "").toLowerCase().includes(serviceNeedle)
  );
  const serviceIds = new Set(serviceNodes.map(node => node.id));
  const adjacentEdges = graph.edges.filter(edge => serviceIds.has(edge.from) || serviceIds.has(edge.to));
  const adjacentIds = new Set(adjacentEdges.flatMap(edge => [edge.from, edge.to]));
  const participants = graph.nodes.filter(node => serviceIds.has(node.id) || adjacentIds.has(node.id));
  const roles = {};

  for (const node of participants) {
    const role = roleForNode(node);
    roles[role] ??= [];
    roles[role].push({
      id: node.id,
      name: node.name,
      file: node.file || node.location?.file || null,
    });
  }
  const files = [...new Set(participants.map(node => node.file || node.location?.file).filter(Boolean))].sort();
  const relatedFacts = graph.facts.filter(fact => files.includes(fact.file));
  const layers = {
    api: { facts: factsByType(relatedFacts, "api.endpoint"), confidence: confidenceForItems(factsByType(relatedFacts, "api.endpoint")) },
    messaging: {
      facts: [
        ...factsByType(relatedFacts, "event.publish"),
        ...factsByType(relatedFacts, "event.subscribe"),
      ],
      confidence: confidenceForItems(relatedFacts.filter(fact => fact.type.startsWith("event."))),
    },
    persistence: { facts: factsByType(relatedFacts, "data.entity"), confidence: confidenceForItems(factsByType(relatedFacts, "data.entity")) },
    configuration: {
      facts: [
        ...factsByType(relatedFacts, "config.key"),
        ...factsByType(relatedFacts, "feature.flag"),
      ],
      confidence: confidenceForItems(relatedFacts.filter(fact => fact.type === "config.key" || fact.type === "feature.flag")),
    },
    externalDependencies: { facts: factsByType(relatedFacts, "external.dependency"), confidence: confidenceForItems(factsByType(relatedFacts, "external.dependency")) },
  };

  // Pattern package v2 enhancements
  const templateFiles = targetService ? generateTemplateFiles({ roles, layers }, targetService) : [];
  const roleMappings = targetService ? generateRoleMappings({ roles }, targetService) : [];
  const requiredInterfaces = targetService ? identifyRequiredInterfaces({ layers }) : [];
  const requiredTests = targetService ? identifyRequiredTests({ roles }) : [];
  const contractChecks = targetService ? identifyContractChecks({ layers }) : [];

  const pattern = {
    patternId: `pattern:${String(sourceService).replace(/[^A-Za-z0-9_.-]+/g, "-").toLowerCase()}.v1`,
    name: `${sourceService} reference pattern`,
    sourceService,
    version: "pattern-package-v2",
    generatedAtUtc: new Date().toISOString(),
    sourceEvidence: participants.map(evidenceForNode),
    sourceFiles: files,
    roles,
    layers,
    // Pattern package v2 additions
    ...(targetService && {
      variables: {
        SourceService: sourceService,
        TargetService: targetService,
        NamespaceBase: `Cortex.Services.${targetService}`,
        ApiRoutePrefix: targetService.toLowerCase(),
        DbContextName: `${targetService}DbContext`,
      },
      templateFiles,
      roleMappings,
      requiredInterfaces,
      requiredTests,
      contractChecks,
    }),
    requiredConventions: [
      "Preserve the observed API, domain, persistence, messaging, configuration, and verification roles where present.",
      "Treat missing roles as unknown, not optional, until reviewed against source and team conventions.",
      ...(templateFiles.length > 0 ? ["Replace all {{VariableName}} placeholders in templates with actual values"] : []),
    ],
    replicationInstructions: [
      "Create a service blueprint before generating code.",
      "Map each existing role to either a new file responsibility or an explicit non-applicable decision.",
      "Run impact, contract, and verification checks before implementation.",
      ...(requiredInterfaces.length > 0 ? [`Implement ${requiredInterfaces.length} required interfaces`] : []),
      ...(contractChecks.length > 0 ? [`Verify ${contractChecks.length} architecture contracts`] : []),
    ],
    verificationPlan: [
      "Run repository tests covering the copied roles.",
      "Run architecture compliance checks when ADR/NFR contracts exist.",
      "Review all low-confidence evidence manually.",
      ...(requiredTests.length > 0 ? [`Add tests for ${requiredTests.length} identified test scenarios`] : []),
    ],
    forbiddenShortcuts: [
      "Do not infer service ownership from names alone when graph evidence is missing.",
      "Do not scaffold code from this package without a reviewed blueprint.",
      ...(requiredInterfaces.length > 0 ? ["Do not skip implementing required interfaces"] : []),
      ...(contractChecks.length > 0 ? ["Do not skip architecture contract verification"] : []),
    ],
  };

  return writeArtifact(out, pattern);
}

export function createServiceBlueprint({
  name,
  fromPattern,
  generateTasks = false,
  out = ".cortex/blueprints/service-blueprint.json",
} = {}) {
  if (!name) throw new Error("--name is required");
  if (!fromPattern) throw new Error("--from-pattern is required");

  const pattern = readJsonSync(resolve(fromPattern));
  const roleEntries = Object.entries(pattern.roles || {});
  const layers = pattern.layers || {};
  const layerFacts = layerName => layers[layerName]?.facts || [];

  // Generate blueprint-to-task structure if enabled
  const tasks = generateTasks ? generateBlueprintTasks(name, pattern) : [];

  const blueprint = {
    blueprintId: `service:${String(name).replace(/[^A-Za-z0-9_.-]+/g, "-").toLowerCase()}.v1`,
    name,
    sourcePattern: pattern.patternId,
    generatedAtUtc: new Date().toISOString(),
    version: "service-blueprint-v2",
    scaffoldPlan: roleEntries.map(([role, participants]) => ({
      role,
      sourceParticipants: participants,
      action: "plan_file_or_explicitly_mark_not_applicable",
      confidence: confidenceForItems(participants),
    })),
    filesToCreate: [],
    filesToModify: [],
    interfacesToImplement: [],
    eventsToPublish: layerFacts("messaging").filter(fact => String(fact.id).includes("event.publish")).map(fact => fact.object),
    eventsToSubscribe: layerFacts("messaging").filter(fact => String(fact.id).includes("event.subscribe")).map(fact => fact.object),
    dataEntities: layerFacts("persistence").map(fact => fact.object),
    configurationKeys: layerFacts("configuration").filter(fact => String(fact.id).includes("config.key")).map(fact => fact.object),
    featureFlags: layerFacts("configuration").filter(fact => String(fact.id).includes("feature.flag")).map(fact => fact.object),
    observability: [],
    tests: [],
    adrNfrChecks: [
      "Run cortex compliance check before implementation.",
    ],
    manualReviewRequired: Object.entries(layers)
      .filter(([, layer]) => layer.confidence === "low" || layer.confidence === "unknown")
      .map(([layerName]) => `${layerName} layer has insufficient evidence.`),
    sectionConfidence: Object.fromEntries(Object.entries(layers).map(([layerName, layer]) => [layerName, layer.confidence])),
    contractsAffected: [],
    requiredTests: [
      "Add or update tests for every role carried from the source pattern.",
      "Add contract/compliance verification when architecture contracts are present.",
    ],
    verificationPlan: pattern.verificationPlan || [],
    guardrails: pattern.forbiddenShortcuts || [],
    // Blueprint-to-task v2 addition
    ...(tasks.length > 0 && { tasks }),
    status: generateTasks ? "executable-tasks" : "plan_only",
  };

  return writeArtifact(out, blueprint);
}

/**
 * Generate executable tasks from a blueprint
 * @param {string} serviceName - Service name
 * @param {Object} pattern - Pattern package
 * @returns {Array} Executable tasks
 */
function generateBlueprintTasks(serviceName, pattern) {
  const tasks = [];
  let taskId = 1;
  const taskDependencies = {};

  // Helper to create a task
  function addTask(name, files, prompt, dependencies = []) {
    const id = `task-${taskId.toString().padStart(3, "0")}`;
    taskId++;

    tasks.push({
      id,
      title: name,
      files,
      prompt,
      verification: [
        `Verify ${name.toLowerCase()} compiles`,
        "Run unit tests for this slice",
      ],
      dependsOn: dependencies,
      estimatedComplexity: dependencies.length > 2 ? "high" : dependencies.length > 0 ? "medium" : "low",
    });

    return id;
  }

  // API layer tasks
  const apiFacts = (pattern.layers?.api?.facts || []);
  if (apiFacts.length > 0) {
    const apiTaskId = addTask(
      `Create API controller for {{TargetService}}`,
      [`src/{{TargetService}}/{{TargetService}}Controller.cs`],
      `Create a REST API controller for {{TargetService}} with endpoints: ${apiFacts.map(f => f.object).join(", ") || "GET, POST, PUT, DELETE"}. Implement proper status codes and error handling. Use dependency injection for services.`
    );
    taskDependencies.api = apiTaskId;
  }

  // Domain layer tasks
  const hasService = (pattern.roles || {}) && Object.keys(pattern.roles).some(r => r.toLowerCase().includes("service"));
  if (hasService) {
    const serviceTaskId = addTask(
      `Create domain service for {{TargetService}}`,
      [`src/{{TargetService}}/{{TargetService}}Service.cs`],
      `Create a domain service implementing business logic. Include: orchestration of operations, validation, and error handling. Follow the pattern from source service.`,
      [taskDependencies.api].filter(Boolean)
    );
    taskDependencies.service = serviceTaskId;
  }

  // Persistence layer tasks
  const persistenceFacts = (pattern.layers?.persistence?.facts || []);
  if (persistenceFacts.length > 0) {
    const repositoryTaskId = addTask(
      `Create repository for {{TargetService}}`,
      [`src/{{TargetService}}/{{TargetService}}Repository.cs`],
      `Create data access repository for {{TargetService}} with CRUD operations. Entities: ${persistenceFacts.map(f => f.object).join(", ") || "ReviewEntity"}. Use Entity Framework or ORM pattern from source service.`,
      [taskDependencies.service].filter(Boolean)
    );

    const dbContextTaskId = addTask(
      `Create DbContext for {{TargetService}}`,
      [`src/{{TargetService}}/{{TargetService}}DbContext.cs`],
      `Create DbContext for {{TargetService}} with DbSets for: ${persistenceFacts.map(f => f.object).join(", ") || "ReviewEntity"}. Include migrations and seed data if applicable.`,
      [repositoryTaskId]
    );
    taskDependencies.persistence = dbContextTaskId;
  }

  // Messaging layer tasks
  const publishFacts = (pattern.layers?.messaging?.facts || []).filter(f => f.id?.includes("publish"));
  const subscribeFacts = (pattern.layers?.messaging?.facts || []).filter(f => f.id?.includes("subscribe"));

  if (publishFacts.length > 0) {
    const publishTaskId = addTask(
      `Implement event publishing for {{TargetService}}`,
      [`src/{{TargetService}}/Events/{{TargetService}}EventPublisher.cs`],
      `Implement event publishing for: ${publishFacts.map(f => f.object).join(", ")}. Use transactional outbox pattern to ensure reliability. Define event contracts and versioning strategy.`,
      [taskDependencies.persistence].filter(Boolean)
    );
    taskDependencies.publish = publishTaskId;
  }

  if (subscribeFacts.length > 0) {
    const subscribeTaskId = addTask(
      `Implement event handling for {{TargetService}}`,
      [`src/{{TargetService}}/Handlers/{{TargetService}}EventHandler.cs`],
      `Implement event handlers for: ${subscribeFacts.map(f => f.object).join(", ")}. Include idempotency checks and error handling. Map events to domain operations.`,
      [taskDependencies.service].filter(Boolean)
    );
    taskDependencies.subscribe = subscribeTaskId;
  }

  // Configuration tasks
  const configFacts = (pattern.layers?.configuration?.facts || []);
  if (configFacts.length > 0) {
    const configTaskId = addTask(
      `Setup configuration for {{TargetService}}`,
      [`src/{{TargetService}}/{{TargetService}}Config.cs`],
      `Setup configuration with keys: ${configFacts.filter(f => f.id?.includes("config.key")).map(f => f.object).join(", ") || "ConnectionString, ApiKey, Features"}. Use dependency injection and environment-based configuration.`
    );
    taskDependencies.config = configTaskId;
  }

  // Testing tasks
  const testDependencies = [taskDependencies.service, taskDependencies.persistence].filter(Boolean);
  const unitTestTaskId = addTask(
    `Create unit tests for {{TargetService}}`,
    [`test/{{TargetService}}.Tests/{{TargetService}}ServiceTests.cs`],
    `Create unit tests covering: service logic, repository methods, event handling. Use test framework from source project. Aim for >80% coverage.`,
    testDependencies
  );

  const integrationTestTaskId = addTask(
    `Create integration tests for {{TargetService}}`,
    [`test/{{TargetService}}.IntegrationTests/{{TargetService}}IntegrationTests.cs`],
    `Create integration tests for end-to-end flows: API → Service → Repository → Database. Include event publishing/handling tests. Use test containers or in-memory database.`,
    [unitTestTaskId]
  );

  // Documentation tasks
  const docTaskId = addTask(
    `Document {{TargetService}} architecture`,
    [`docs/services/{{TargetService}}.md`],
    `Document {{TargetService}} architecture including: API endpoints, events published/subscribed, data entities, configuration. Include architecture decision records (ADRs) for non-obvious choices.`,
    [integrationTestTaskId]
  );

  return tasks;
}

export default {
  createServiceBlueprint,
  extractPatternPackage,
};
