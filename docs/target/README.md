---
status: target
since: 0.3.0
stability: planned
---

# Target Architecture & Future Features

This folder contains the architectural vision and roadmap for Cortex.

⚠️ **Note:** Features here are planned but not implemented. Timelines and designs may change based on community input and technical discoveries.

## Planned Major Features

### Tier 1: Implementation Assistance (Q2 2024)

#### Autonomous Patch Generation

**Goal:** Generate code patches with architectural confidence.

```
cortex patch generate <feature-description> 
  --target <service> 
  [--pattern <template>] 
  [--compliance <report>]
```

**Capabilities:**
- Multi-step patch generation
- Architectural pattern matching
- Contract-aware modifications
- Automated test generation
- Rollback-ready diffs
- Human approval gates

Detailed design is not yet committed. Keep this as roadmap intent until runtime code and tests exist.

#### Interactive Blueprint Builder

**Goal:** Step-by-step service design with live validation.

```
cortex blueprint build <service-name>
  --from-pattern <template>
  --interactive
```

**Capabilities:**
- Role-by-role decision workflow
- Real-time compliance feedback
- Contract validation at each step
- Live test gap analysis
- Architecture review gates
- Export as code or blueprint

Detailed design is not yet committed. Keep this as roadmap intent until runtime code and tests exist.

### Tier 2: Continuous Compliance (Q3 2024)

#### Continuous Compliance Monitoring

**Goal:** Automated compliance gates in CI/CD pipelines.

```yaml
# In your CI/CD pipeline
- uses: cortex/compliance-gate
  with:
    compliance-file: .cortex/compliance.json
    detectors:
      - security
      - resilience
    fail-on: error
    report-format: markdown
```

**Capabilities:**
- Pre-commit checks
- PR/MR compliance reporting
- Trend analysis over time
- Automatic remediation suggestions
- Team-level compliance dashboards

Detailed design is not yet committed. Keep this as roadmap intent until runtime code and tests exist.

#### MCP Server Integration (Full Runtime)

**Goal:** Deep integration with Model Context Protocol for agent-driven analysis.

```
cortex serve --mcp
  --cortex-insights
  --feature-planning
  --compliance-gating
  --impact-analysis
```

**Capabilities:**
- Full MCP stdio transport
- Tool definitions for Claude/GPT
- Resource types for artifacts
- Sampling and streaming output
- Session persistence
- Agent memory integration

Detailed design is not yet committed. Keep this as roadmap intent until runtime code and tests exist.

### Tier 3: Autonomous Operations (Q4 2024)

#### Distributed Session Execution

**Goal:** Multi-step approval workflows with human-in-the-loop.

```bash
cortex execute <task-id> \
  --session workflow-123 \
  --approvers [@alice, @bob] \
  --sla 4h
```

**Capabilities:**
- Workflow engine with state tracking
- Approval routing and notifications
- SLA enforcement
- Audit trail and compliance
- Rollback orchestration
- Integration with VCS

Detailed design is not yet committed. Keep this as roadmap intent until runtime code and tests exist.

#### Event-Driven Compliance Enforcement

**Goal:** Real-time enforcement via pub/sub events.

```
cortex subscribe code-review-complete \
  --pattern @not-compliance-approved \
  --action block-merge \
  --notify-author
```

**Capabilities:**
- Pub/sub event subscriptions
- Pattern-based enforcement rules
- Automatic merge blocking
- Event replay and auditing
- Integration with GitHub/GitLab
- Team notification workflows

Detailed design is not yet committed. Keep this as roadmap intent until runtime code and tests exist.

---

## Architectural Vision

### Core Principle: Evidence-First Everything

All features follow the principle of **evidence-first decision making:**

1. **Collect evidence** — Graph facts, code patterns, compliance signals
2. **Analyze evidence** — Confidence scoring, risk assessment
3. **Propose actions** — Recommendations with reasoning
4. **Request approval** — Human gates at strategic points
5. **Execute & verify** — Automated with audit trail

### Design Constraints

- **No magic** — All decisions must be explainable
- **Human authority** — Humans make final choices
- **Auditability** — Complete trace of what happened and why
- **Safety-first** — Conservative recommendations until confidence is high
- **Team-aware** — Respect approval chains and expertise

---

## Technology Roadmap

| Component | Current | Target | Timeline |
|-----------|---------|--------|----------|
| Graph representation | JSON files | Graph database (optional) | 0.5.0 |
| Compliance storage | JSON artifacts | Database with versioning | 0.5.0 |
| CLI execution | Synchronous | Background jobs + webhooks | 0.4.0 |
| MCP integration | Tools only | Full server runtime | 0.3.0 |
| Approval workflows | Manual gates | Workflow engine | 0.4.0 |
| Agent integration | Prompt templates | Autonomous execution | 0.5.0 |

---

## Community Priorities

### Your Input Shapes the Roadmap

Features are prioritized by:
1. **Community demand** — What do users need most?
2. **Strategic value** — Does it advance the vision?
3. **Dependency chain** — What needs to ship first?
4. **Implementation feasibility** — Can we build it well?

[Vote on features →](https://github.com/your-org/cortex/discussions/roadmap)

---

## Design Documents

Each major feature has a detailed design document:

| Feature | Status | Link |
|---------|--------|------|
| Autonomous Patch Generation | Planned | Roadmap intent only |
| Interactive Blueprint Builder | Planned | Roadmap intent only |
| Continuous Compliance | Planned | Roadmap intent only |
| MCP Server Integration | Planned | Roadmap intent only |
| Distributed Sessions | Planned | Roadmap intent only |
| Event-Driven Compliance | Planned | Roadmap intent only |

---

## Architecture Decision Records (ADRs)

Key architectural decisions are documented here:

- [ADR-0001: Capability-Oriented Control Plane](../decisions/ADR-0001-capability-oriented-agent-control-plane.md)
- [ADR-0002: Human-Approved Memory](../decisions/ADR-0002-human-approved-memory.md)
- [ADR-0003: Evidence-First Proposals](../decisions/ADR-0003-evidence-first-proposals.md)
- [ADR-0004: Tool Generation is Spec-First](../decisions/ADR-0004-tool-generation-is-spec-first.md)

---

## Contributing to the Vision

**Want to help shape the future?**

1. Read the relevant roadmap section
2. Open an issue with your feedback
3. Propose alternatives with reasoning
4. Participate in RFC discussions

Contribution guidance is tracked outside this package until a repository-level contribution guide is added.

---

## See Also

- [Runtime overview](../../README.md)
- [Hardening notes](../superpowers-next-hardening.md)
- [Documentation Tier System](../TIERED_DOCS.md)
- [Principles & Non-Goals](../doctrine/)
