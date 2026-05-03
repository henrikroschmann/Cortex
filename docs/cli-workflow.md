# Cortex CLI Workflow Guide

This document outlines the purely manual, CLI-driven approach for using Cortex to analyze a repository, understand its architecture, audit specific components (like feature flags), and plan new features.

## 1. Analyze the Repository

Before running any advanced workflows, Cortex needs to map the repository and generate its intelligence artifacts.

```bash
# Run the full analysis pipeline on the current repository
cortex analyze . --out .cortex
```

This generates the `.cortex/` directory, containing the graph, semantic index, signatures, and architecture summaries.

## 2. Understand the Architecture

To get a high-level understanding of the repository's architecture without reading the entire codebase:

**Option A: Direct Artifact Read**
The fastest way is to read the generated markdown summary:
```bash
cat .cortex/repo_architecture.md
```

**Option B: Guided Architecture Review**
If you want to perform a structured review, route the task through the skills engine:
```bash
cortex skills route "review architecture" --mode plan
```
*Output will suggest the `architecture-review` skill and `tier-1-orient` context.*

Retrieve the specific playbook:
```bash
cortex skills get architecture-review --task "review architecture" --mode plan
```
This prints the exact steps and evidence gathering commands required to conduct a thorough architecture review.

## 3. Find Feature Flags

Cortex includes specialized playbooks for auditing specific architectural patterns, such as feature flags.

1. **Route the intent:**
   ```bash
   cortex skills route "audit feature flags and their blast radius" --mode plan
   ```
   *Output suggests the `feature-flag-blast-radius-audit` skill.*

2. **Load the playbook:**
   ```bash
   cortex skills get feature-flag-blast-radius-audit --task "audit feature flags" --mode plan
   ```

3. **Execute Evidence Commands:**
   The playbook will instruct you to run specific graph tracing commands. For example, if you know a specific flag symbol, you trace its impact:
   ```bash
   cortex trace-impact "<FeatureFlagSymbolId>" --graph .cortex/graph --direction both
   ```
   You then review the trace output to see exactly which services and endpoints depend on that flag.

## 4. Plan a New Feature

When planning a new feature, you want to ensure it aligns with existing patterns and doesn't break established contracts.

1. **Route the Feature Request:**
   ```bash
   cortex skills route "add reminder notification worker" --mode plan
   ```

2. **Load the Feature Development Guide:**
   ```bash
   cortex skills get feature-development-guide --task "add reminder notification worker" --mode plan
   ```

3. **Generate a Context Pack (Optional but recommended):**
   If you are passing this context to an external LLM manually, generate a capability-gated context pack:
   ```bash
   cortex context "add reminder notification worker" --graph .cortex/graph --out .cortex/context/feature-ctx.json
   ```

4. **Propose the Change:**
   Create an evidence-first proposal skeleton:
   ```bash
   cortex propose "add reminder notification worker" --target <ServiceSymbolId> --out-dir .cortex/proposals
   ```
   This creates a formal proposal directory that you can iteratively verify and approve using `cortex proposal verify` before implementation begins.
