---
name: cortex
description: Use Cortex repository intelligence through the Cortex CLI for architecture review, bug investigation, refactoring safety, service mapping, policy/control review, context extraction, impact analysis, evidence-first proposals, and other graph-backed codebase analysis tasks.
---

# Cortex

Use this skill when a task benefits from Cortex's repository analysis, resource graph, impact tracing, context packs, proposal skeletons, or bundled internal skills.

## Runtime Boundary

Cortex currently provides repository analyzer artifacts, graph impact analysis, capability-gated context packs, evidence-first proposal skeletons, skill routing, and preview human-approved memory commands.

Do not describe Cortex as a complete MCP runtime, autonomous execution system, generated tool lifecycle, or universal policy enforcement layer unless the repository runtime proves that capability.

## CLI Selection

Prefer the installed CLI:

```bash
cortex <command>
```

If `cortex` is not available and you are inside the Cortex repository, use the repo-local fallback:

```bash
node cli/index.js <command>
```

Respect the current client approval model before running shell commands. This skill does not pre-approve broad shell or bash execution.

## Task Workflow

1. Choose the mode from the user's intent:
   - `plan` for design, architecture, review, migration, or proposal tasks.
   - `fix` for bug investigation or repair tasks.
   - `implement` for feature or refactoring tasks that will change code.
   - `run` for general execution when no narrower mode applies.

2. Route the task through Cortex:

```bash
cortex skills route "<task>" --repo <repoPath> --mode <mode>
```

Fallback:

```bash
node cli/index.js skills route "<task>" --repo <repoPath> --mode <mode>
```

3. Load the selected internal Cortex skill with context:

```bash
cortex skills get <skillId> --task "<task>" --repo <repoPath> --mode <mode>
```

Fallback:

```bash
node cli/index.js skills get <skillId> --task "<task>" --repo <repoPath> --mode <mode>
```

4. Follow the returned internal skill instructions from `src/skills/*`. Do not duplicate or guess the detailed playbook when the CLI can return it.

## Evidence Commands

Refresh analysis artifacts when Cortex outputs are missing, stale, or required by the selected workflow:

```bash
cortex analyze <repoPath> --out <repoPath>/.cortex --skip-repomix
```

Build a scoped context pack when the task needs capability-gated evidence:

```bash
cortex context "<task>" --graph <repoPath>/.cortex/graph --out <repoPath>/.cortex/context/cortex-context.json
```

Trace a concrete symbol, service, event, or contract when impact or blast radius matters:

```bash
cortex trace-impact "<symbolId>" --graph <repoPath>/.cortex/graph --direction both --max-depth 4
```

Create an evidence-first proposal skeleton when a code, architecture, contract, policy, or test change needs reviewable artifacts:

```bash
cortex propose "<task>" --target "<symbolId>" --graph <repoPath>/.cortex/graph --out-dir <repoPath>/.cortex/proposals
```

Use the same `node cli/index.js ...` fallback form for these commands when the installed CLI is unavailable.

## Reasoning Rules

- Prefer Cortex CLI output, generated graph artifacts, context packs, traces, proposals, tests, schemas, and approved memory as evidence.
- Label unsupported conclusions as assumptions.
- Adapt paths, symbols, services, and verification commands to the target repository.
- Keep the external skill thin: use Cortex's internal skill router rather than manually expanding every `src/skills/*` workflow.
