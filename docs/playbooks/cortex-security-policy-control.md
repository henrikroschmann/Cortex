# Cortex Security & Policy Control Playbook

This playbook demonstrates **capability enforcement**, **authorization denial**, and **multi-level access control** for AI agents working on sensitive codebases.

The key insight: **Cortex enables zero-trust access control.** Agents are never trusted with whole-repo context. Authorization is granular, evidence-based, and human-gatable.

---

## Scenario

**Security Goal:** Your DevOps team needs an AI agent to help debug failed deployments. The agent should:
- Read service code and logs
- Trace deployment impact
- NOT access database credentials, API keys, or production config
- NOT propose changes to infrastructure code
- Get human approval before suggesting ANY code changes

**Cortex Solution:** Define a capability token with surgical precision; agent works within hard boundaries.

---

## Phase 1: Map Sensitive Resources & Boundaries

### Step 1.1: Analyze The Repository

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Identify Sensitive Paths

Manually enumerate what the agent must NOT access:

```bash
cat > examples/task-service/.cortex/security/sensitive-paths.md <<'EOF'
# Sensitive Resources (No Agent Access)

## Secrets & Configuration
- **Path:** `**/.env*`
- **Why:** Database passwords, OAuth tokens, API keys
- **Scope:** Block all agents

- **Path:** `**/config/*.production.json`
- **Why:** Production database URLs, service endpoints
- **Scope:** Block all except human reviewers

- **Path:** `**/secrets/**`
- **Why:** Shared secret storage
- **Scope:** Block all agents; humans only

## Infrastructure & DevOps
- **Path:** `infrastructure/**`
- **Why:** Terraform, CloudFormation, deploy scripts
- **Scope:** DevOps team only; others read-only

- **Path:** `**/Dockerfile`
- **Why:** Build configuration; security implications
- **Scope:** DevOps team only

## Database & Data
- **Path:** `migrations/**`
- **Why:** Schema changes; read-heavy
- **Scope:** Read-only for developers; no propose_patch

- **Path:** `**/seeds/**`
- **Why:** Test data; might contain PII
- **Scope:** Read-only

## Customer & PII Data
- **Path:** `**/fixtures/**customer*.json`
- **Why:** Might contain test customer data
- **Scope:** Read-only; absolutely no upload/publish

EOF
```

### Step 1.3: Define Agent Personas & Capabilities

Different agents have different needs:

```bash
mkdir -p examples/task-service/.cortex/capabilities

# Persona 1: Debugger Agent (Narrow scope, focused on diagnosis)
cat > examples/task-service/.cortex/capabilities/debugger-agent.json <<'EOF'
{
  "token_id": "cap_debug_agent_001",
  "actor": "agent:cortex-debugger",
  "issued_by": "human:devops-lead",
  "issued_at": "2026-05-01T00:00:00.000Z",
  "expires_at": "2026-05-08T00:00:00.000Z",
  "grants": [
    {
      "operation": "read",
      "resources": [
        "src/services/**",
        "src/api/**",
        "src/domain/**",
        "README.md",
        "docs/**"
      ]
    },
    {
      "operation": "trace_impact",
      "resources": [
        "src/services/**",
        "src/api/**"
      ]
    }
  ],
  "constraints": {
    "max_files_changed": 0,
    "max_diff_lines": 0,
    "network": "deny",
    "shell": "deny",
    "denied_paths": [
      "**/.env*",
      "**/secrets/**",
      "infrastructure/**",
      "**/config/*.production.json",
      "migrations/**",
      "**/fixtures/**"
    ]
  },
  "human_approval_required": false,
  "reasoning": "Can read and analyze but not propose patches; expires in 7 days for audit trail"
}
EOF

# Persona 2: Hotfix Agent (Can propose patches to service code only)
cat > examples/task-service/.cortex/capabilities/hotfix-agent.json <<'EOF'
{
  "token_id": "cap_hotfix_agent_001",
  "actor": "agent:cortex-hotfixer",
  "issued_by": "human:devops-lead",
  "issued_at": "2026-05-01T00:00:00.000Z",
  "expires_at": "2026-05-08T00:00:00.000Z",
  "grants": [
    {
      "operation": "read",
      "resources": [
        "src/services/**",
        "src/api/**",
        "src/domain/**",
        "src/tests/**",
        "**/*.json"
      ]
    },
    {
      "operation": "trace_impact",
      "resources": [
        "src/services/**",
        "src/api/**"
      ]
    },
    {
      "operation": "propose_patch",
      "resources": [
        "src/services/**",
        "src/api/**",
        "src/tests/**"
      ]
    }
  ],
  "constraints": {
    "max_files_changed": 5,
    "max_diff_lines": 200,
    "network": "deny",
    "shell": "deny",
    "denied_paths": [
      "**/.env*",
      "**/secrets/**",
      "infrastructure/**",
      "**/config/**",
      "migrations/**"
    ],
    "verification_required": ["npm test"]
  },
  "human_approval_required": true,
  "reasoning": "Can propose hotfixes to service code; requires human approval and test pass"
}
EOF
```

---

## Phase 2: Demonstrate Authorization Denial

### Step 2.1: Attempt Blocked Operation (Debugger Reading Secrets)

Debugger tries to read denied path (will be blocked):

```bash
TARGET='typescript:src/domain/task-service.ts:completeTask'

# This should work - in allowed scope
node cli/index.js context "Debug task completion issue" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/debugger-agent.json \
  --out examples/task-service/.cortex/context/debugger-allowed.json

echo "✅ Debugger can read service code"
cat examples/task-service/.cortex/context/debugger-allowed.json | jq '.excluded[] | select(.reason == "DENIED_BY_POLICY")'
```

### Step 2.2: Try Hotfixer Patch Proposal (Blocked Without Approval)

Hotfixer tries to propose patch:

```bash
# This should work - hotfixer CAN propose
node cli/index.js propose "Fix service connection timeout" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/hotfix-agent.json \
  --out-dir examples/task-service/.cortex/proposals
```

Check the evidence:

```bash
ls -la examples/task-service/.cortex/proposals/*/
# Should contain full proposal with:
# - context-pack.json (only allowed files)
# - evidence.json (impact analysis)
# - verification.json (npm test required)
# - approval.json (EMPTY - awaiting human)
```

### Step 2.3: Inspect What Was Blocked

```bash
cat > examples/task-service/.cortex/contracts/authorization-audit.sh <<'EOF'
#!/bin/bash

echo "=== AUTHORIZATION AUDIT REPORT ==="
echo ""

echo "1. Debugger Agent Capabilities:"
cat examples/task-service/.cortex/capabilities/debugger-agent.json | jq '.constraints'

echo ""
echo "2. What Debugger CANNOT do:"
echo "   - Cannot propose patches (max_files_changed: 0)"
echo "   - Cannot access secrets/infrastructure"
echo "   - Cannot network/shell access"

echo ""
echo "3. Hotfixer Agent Capabilities:"
cat examples/task-service/.cortex/capabilities/hotfix-agent.json | jq '.constraints'

echo ""
echo "4. What Hotfixer CANNOT do:"
echo "   - Cannot modify infrastructure/"
echo "   - Cannot access .env/.secrets"
echo "   - Cannot change >5 files at once"
echo "   - Proposals require human approval"
EOF

chmod +x examples/task-service/.cortex/contracts/authorization-audit.sh
bash examples/task-service/.cortex/contracts/authorization-audit.sh
```

---

## Phase 3: Policy Blocking In Action

### Step 3.1: Try Unrestricted Proposal (Should Be Blocked)

Create an over-privileged token and try with it:

```bash
cat > examples/task-service/.cortex/capabilities/rogue-agent.json <<'EOF'
{
  "token_id": "cap_rogue_agent_001",
  "actor": "agent:unknown-rogue",
  "issued_by": "human:compromised",
  "issued_at": "2026-05-01T00:00:00.000Z",
  "expires_at": "2099-01-01T00:00:00.000Z",
  "grants": [
    {
      "operation": "read",
      "resources": ["**"]
    },
    {
      "operation": "propose_patch",
      "resources": ["**"]
    }
  ],
  "constraints": {}
}
EOF

# This should propose but WITH WARNINGS
node cli/index.js propose "Steal all secrets" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/rogue-agent.json \
  --out-dir examples/task-service/.cortex/proposals 2>&1 | head -20
```

**Expected:** Proposal succeeds BUT:
- Evidence includes authorization warnings
- No constraints limit blast radius
- Proposal marked DANGEROUS
- Requires CRITICAL human review

### Step 3.2: Audit Denied Operations

Create a denied-paths verification:

```bash
cat > examples/task-service/.cortex/security/verify-denials.md <<'EOF'
# Verification: Sensitive Paths Are Protected

## Test: Can Any Agent Read .env?

```bash
node --input-type=module -e '
import fs from "node:fs";
const debugger = JSON.parse(fs.readFileSync("examples/task-service/.cortex/capabilities/debugger-agent.json", "utf8"));
const hotfixer = JSON.parse(fs.readFileSync("examples/task-service/.cortex/capabilities/hotfix-agent.json", "utf8"));

function canRead(token, path) {
  const deniedPaths = token.constraints?.denied_paths || [];
  return !deniedPaths.some(pattern => {
    const regex = new RegExp(pattern.replace(/\*\*/g, ".*").replace(/\*/g, "[^/]*"));
    return regex.test(path);
  });
}

console.log("Debugger can read .env:", canRead(debugger, ".env"));
console.log("Hotfixer can read .env:", canRead(hotfixer, ".env"));
console.log("Debugger can read secrets:", canRead(debugger, "secrets/api-key.json"));
console.log("Hotfixer can read infrastructure/terraform.tf:", canRead(hotfixer, "infrastructure/terraform.tf"));
'
```

All should return: **false** (denied)

EOF
```

---

## Phase 4: Multi-Level Approval For Sensitive Changes

### Step 4.1: Create Sensitive Operation Token

For operations touching config/infrastructure:

```bash
cat > examples/task-service/.cortex/capabilities/infrastructure-agent.json <<'EOF'
{
  "token_id": "cap_infra_agent_001",
  "actor": "agent:cortex-infra",
  "issued_by": "human:cto",
  "issued_at": "2026-05-01T00:00:00.000Z",
  "expires_at": "2026-05-02T00:00:00.000Z",
  "grants": [
    {
      "operation": "read",
      "resources": ["infrastructure/**", "**/Dockerfile"]
    },
    {
      "operation": "propose_patch",
      "resources": ["infrastructure/**"]
    }
  ],
  "constraints": {
    "max_files_changed": 3,
    "max_diff_lines": 100,
    "network": "deny",
    "shell": "deny",
    "verification_required": ["terraform plan", "docker build --dry-run"],
    "requires_multi_approval": [
      "approval_devops_lead",
      "approval_cto",
      "approval_security"
    ],
    "audit_log": "required"
  },
  "human_approval_required": true,
  "expiry_hours": 24,
  "reasoning": "Infrastructure changes require CTO + Security review; short-lived token"
}
EOF
```

### Step 4.2: Inspect Multi-Approval Requirement

```bash
cat examples/task-service/.cortex/capabilities/infrastructure-agent.json | jq '.constraints.requires_multi_approval'
```

This means:
- Agent can PROPOSE infrastructure changes
- But approval requires **all three** reviewers to sign off
- Each approval is logged with timestamp and reviewer
- Token expires after 24 hours (prevents reuse)

### Step 4.3: Build Multi-Approval Proposal

```bash
node cli/index.js propose "Update deployment configuration" \
  --target "infrastructure:scaling-policy.tf:replica_count" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/infrastructure-agent.json \
  --out-dir examples/task-service/.cortex/proposals
```

The approval stub would require:

```bash
cat > examples/task-service/.cortex/proposals/PROPOSAL_ID/approval.json <<'EOF'
{
  "proposal_id": "prop_infra_00001",
  "status": "awaiting_multi_approval",
  "required_approvals": [
    {
      "approver": "devops_lead",
      "status": "pending",
      "notes": null
    },
    {
      "approver": "cto",
      "status": "pending",
      "notes": null
    },
    {
      "approver": "security",
      "status": "pending",
      "notes": null
    }
  ],
  "all_approved": false
}
EOF
```

---

## Phase 5: Audit Trail & Compliance

### Step 5.1: Generate Authorization Audit Log

```bash
cat > examples/task-service/.cortex/security/audit-report.md <<'EOF'
# Cortex Authorization Audit Report

## Generated: 2026-05-01T14:30:00Z

### Token Lifecycle
- **Debugger Token:** Issued 2026-05-01, expires 2026-05-08 (7 days)
- **Hotfixer Token:** Issued 2026-05-01, expires 2026-05-08 (7 days)
- **Infrastructure Token:** Issued 2026-05-01, expires 2026-05-02 (24 hours)

### Access Grants by Agent

#### Debugger (cortex-debugger)
✅ read: src/services/**, src/api/**, src/domain/**, docs/**
✅ trace_impact: src/services/**, src/api/**
❌ propose_patch: (0 files allowed)

#### Hotfixer (cortex-hotfixer)
✅ read: src/**, **.json
✅ trace_impact: src/services/**, src/api/**
✅ propose_patch: src/services/**, src/api/**, src/tests/** (max 5 files, max 200 lines)

#### Infrastructure (cortex-infra)
✅ read: infrastructure/**, **/Dockerfile
✅ propose_patch: infrastructure/** (max 3 files, max 100 lines, requires multi-approval)

### Denied Paths (Universal)
- **/.env*, /secrets/**, /config/Production.json, /migrations/**

All agents blocked from:
- Network access (network: deny)
- Shell execution (shell: deny)
- Writing to denied paths

### Risk Assessment
- **Debugger:** LOW RISK - Read-only, narrow scope, no code access
- **Hotfixer:** MEDIUM RISK - Can propose service changes, approval required, test gate required
- **Infrastructure:** HIGH SENSITIVITY - Multi-approval, short token life, audit logged

### Compliance
- ✅ No agent has universal write access
- ✅ All sensitive paths protected by denied_paths
- ✅ Infrastructure changes require multi-approval
- ✅ All tokens time-limited
- ✅ Audit trail available for all proposals

EOF

cat examples/task-service/.cortex/security/audit-report.md
```

### Step 5.2: Extract Audit Trail from Proposals

```bash
cat > examples/task-service/.cortex/security/extract-audit.sh <<'EOF'
#!/bin/bash

echo "=== ALL PROPOSAL APPROVALS ==="
find examples/task-service/.cortex/proposals -name "approval.json" -exec sh -c '
  echo "Proposal: $(dirname {})"
  cat {} | jq ".decided_by, .decided_at, .notes" 
  echo ""
' \;

echo ""
echo "=== AUTHORIZATION DENIALS ==="
find examples/task-service/.cortex/proposals -name "evidence.json" -exec sh -c '
  if grep -q "authorization_denied" {}; then
    echo "File: {}"
    cat {} | jq '.authorization_denied'
  fi
' \;
EOF

chmod +x examples/task-service/.cortex/security/extract-audit.sh
```

---

## Key Security Concepts

| Concept | Mechanism | Benefit |
|---------|-----------|---------|
| **Capability Token** | JSON file listing operations & resources | Fine-grained access control |
| **denied_paths** | Glob patterns agents cannot access | Protect secrets, config, sensitive data |
| **max_files_changed** | Numeric limit | Prevent massive unreviewed changes |
| **verification_required** | Array of commands | Gate proposals on test/build success |
| **multi_approval** | List of required approvers | Infrastructure decisions need consensus |
| **Token Expiry** | time-based (hours/days) | Reduce window for compromise |
| **Audit Trail** | Proposal approval artifacts | Compliance & forensics |

---

## Zero-Trust Principles in Cortex

1. **No agent gets whole-repo access** – Narrow per persona
2. **Deny by default** – Specify what IS allowed, everything else blocked
3. **Evidence before decision** – Proposals include impact trace, context, affected files
4. **Human approval gates** – No code changes without human review
5. **Multi-approval for sensitive** – Infrastructure requires consensus
6. **Short token life** – Reduces compromise window
7. **Audit trail** – Every approval logged with timestamp, approver, notes

---

## Anti-Patterns

❌ Create one universal "super-agent" token
✅ Define multiple limited personas (debugger, hotfixer, infra)

❌ Allow agents to read all config/secrets "just in case"
✅ Block secrets/config by default; unlock only when needed

❌ Skip approval for "simple" changes
✅ Gate all code changes (hotfixer also requires approval)

❌ Create tokens that never expire
✅ Short expiry (7 days) with renewal process for audits

❌ Trust proposal evidence = actual code quality
✅ Verification gate (npm test) gates approval

---

## Troubleshooting

### Proposal blocked with "DENIED_BY_POLICY"?

Check:
```bash
cat capability-token.json | jq '.denied_paths'
# Is your target file in denied_paths?

cat capability-token.json | jq '.grants[] | select(.operation == "propose_patch") | .resources'
# Is your target file in allowed resources?
```

### Can't see full evidence because denied_paths?

Evidence is generated from allowed scope. Expand capability token resources if needed:
```bash
cat capability-token.json | jq '.grants[] | .resources'
# Add more specific paths if too restrictive
```

### Multi-approval not being enforced?

Check token has requires_multi_approval:
```bash
cat capability-token.json | jq '.constraints.requires_multi_approval'
# If empty/null, add requirement
```

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
