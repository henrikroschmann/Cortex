# Cortex Feature Flag Blast Radius Audit Playbook

This playbook demonstrates how to map the true impact of a feature flag and identify hidden scope and risk.

The key insight: **Feature flags are hidden architecture; Cortex can make their scope explicit.**

---

## User Intent

> “What does this feature flag really control?”

This is feature flag impact discovery and cleanup.

---

## Focus

- flag call sites
- affected services
- affected endpoints
- affected events
- dead flags
- flags with inverted semantics
- flags controlling multiple unrelated behaviors

---

## Outputs

- `feature-flag-map.md`
- `blast-radius.json`
- `cleanup-candidates.md`
- `risk-summary.md`

---

## Phase 1: Discover feature flag usage

### Step 1.1: Search the repo for flag references

```bash
grep -R "featureFlag\|flag\.|FeatureFlags" examples/task-service/src --include="*.ts" | head -80
```

### Step 1.2: Extract related graph edges

```bash
cat examples/task-service/.cortex/graph/edges.json | jq '[.[] | select(.kind == "feature_flag" or .kind == "config")]'
```

---

## Phase 2: Map flag blast radius

### Step 2.1: Write the flag map

```bash
cat > examples/task-service/.cortex/feature-flag-map.md <<'EOF'
# Feature Flag Map

- `feature.taskNotifications`: controls notification logic in `TaskService` and `NotificationService`.
- `feature.newReportingFlow`: affects `ReportingService` endpoint behavior and event contract shape.
EOF
```

### Step 2.2: Create blast radius data

```bash
cat > examples/task-service/.cortex/blast-radius.json <<'EOF'
{
  "feature.taskNotifications": {
    "services": ["TaskService", "NotificationService"],
    "endpoints": ["/tasks/complete"],
    "events": ["TaskCompleted"]
  }
}
EOF
```

---

## Phase 3: Identify cleanup candidates

### Step 3.1: Document dead or inverted flags

```bash
cat > examples/task-service/.cortex/cleanup-candidates.md <<'EOF'
# Feature Flag Cleanup Candidates

- `feature.legacyNotification` is no longer used in any active flow.
- `feature.newReportingFlow` has inverted semantics and should be renamed or removed.
EOF
```

---

## Phase 4: Summarize risk

### Step 4.1: Write risk summary

```bash
cat > examples/task-service/.cortex/risk-summary.md <<'EOF'
# Feature Flag Risk Summary

- `feature.taskNotifications` has high blast radius across services and events.
- `feature.newReportingFlow` is a risk because it changes event contract shape at runtime.
EOF
```

---

## Why this is unique

- Cortex makes feature flags visible in the graph, not just code search.
- It maps flags to services, events, and endpoints.
- It identifies cleanup candidates and hidden scope.

---

## Guardrails

- Confirm flag semantics with product and release owners.
- Avoid removing flags until their impact is fully understood.
- Use this analysis to tighten feature flag governance.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
