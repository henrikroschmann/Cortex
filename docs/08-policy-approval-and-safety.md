# Policy Approval And Safety

## Purpose

The policy layer classifies task risk and inserts approval gates for high-risk mutating work. It gives clients a safety boundary around sessions without taking over command execution.

## User-Facing Entry Points

- Session creation uses policy automatically.
- MCP tools support explicit approval requests and user decisions:
  - `request_approval`
  - `record_user_decision`
- CLI equivalents:
  - `flexus session approve`
  - `flexus session decide`

## How It Works

`core/policy-engine.js` infers risk from the objective text and mode:

- High risk when the task mentions `migration`, `deploy`, `secret`, `credential`, `infra`, `database`, `schema`, `refactor all`, or `cross-cutting`.
- Low risk for `plan` mode or docs/comment tasks.
- Medium risk for common implementation terms such as `fix`, `feature`, `implement`, `update`, `wire`, `scaffold`, and `refactor`.
- Low risk by default when nothing matches.

The policy object includes:

- `riskLevel`
- `requiresApprovalForMutations`
- allowed command categories: read, build, test, lint, git-status.
- restricted command categories: network, deployment, secret-access, destructive-git.
- allowed file roots: repo path and `.flexus`.
- denied path patterns: `.git`, `node_modules`, `bin`, `obj`.
- network defaults set to disallowed for the workflow backbone.

During `advanceSession`, Flexus evaluates the next node. High-risk mutating nodes require approval before work proceeds. Mutating node types are:

- `implement_change`
- `repair_failure`
- `update_docs`

When approval is required, the session is marked blocked and an approval record is added. Approved decisions return the session to running; rejected decisions keep it blocked.

## Data/Files Produced

Approval state is stored in session state:

- `approvals[]`
- `decisions[]`
- node result data for approval nodes.

Approval events are appended to the session event log:

- `approval_required`
- `approval_requested`
- `approval_resolved`

When SQLite history is enabled, approval requests and decisions are also logged in `history.db`.

## Important Code Paths

- `flexus/flexus/core/policy-engine.js`: risk classification and node policy evaluation.
- `flexus/flexus/core/session/session.js`: approval handling during advance and explicit approval APIs.
- `flexus/flexus/core/tasks/task-graph-builder.js`: optional approval node insertion.
- `flexus/flexus/mcp-server/tools/workflow-tools.js`: MCP approval tools.
- `flexus/flexus/cli/commands/session.js`: CLI approval commands.

## Constraints And Gaps

- Policy classification is keyword-based.
- The policy object documents allowed and restricted categories, but the external agent runtime is responsible for actual command enforcement.
- Branch requirements are present as metadata and currently state that branch workflows can be enforced by clients or future policy layers.
- Explicit approval requests can block any session, independent of the high-risk policy gate.
