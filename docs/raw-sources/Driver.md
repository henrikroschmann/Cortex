Yes — this is a strong direction. But I’d define it as **self-improving**, not fully self-evolving.

Fully self-evolving code is dangerous and usually becomes garbage without guardrails. The unique version is:

> **A local coding intelligence layer that continuously observes the repo, learns its patterns, proposes improvements, generates tools, tests itself, and only evolves through verified pull requests.**

Gemma 4 exists in Google’s Gemma release notes as of March 31, 2026, with E2B, E4B, 31B and 26B A4B variants; Ollama’s public library still prominently lists Gemma 3 models with 128K context and up to 27B sizes, so check exact Ollama availability before assuming `ollama run gemma4` works. ([Google AI for Developers][1])

## The simulation I would run

### Machine

Your **RTX 3090 24GB** is enough for fast local coding loops with quantized models. It is not ideal for huge 70B+ models, but it is excellent for:

* repo summarization
* AST extraction
* test generation
* patch proposal
* code review
* local agent loops
* tool generation

The key is not “one giant model”. The key is **many small verified loops**.

## Architecture: Cortex as a living repo organism

```txt
repo/
  .cortex/
    manifest.json
    artefacts/
      architecture.md
      symbols.json
      dependency-graph.json
      conventions.md
      decisions.md
      test-map.json
      hotspots.json
    memory/
      accepted-patterns.json
      rejected-changes.json
      recurring-failures.json
      generated-tools.json
    proposals/
      2026-04-30-add-symbol-indexer/
        intent.md
        patch.diff
        verification.md
        score.json
```

## Core loop

```txt
1. Observe repo changes
2. Rebuild repo facts
3. Detect drift
4. Find improvement opportunity
5. Generate proposal
6. Run tests / lint / build / benchmarks
7. Score result
8. Create PR-style patch
9. Human approves
10. Memory updates
```

Important: **step 9 must exist**. Without human approval, it becomes a self-corrupting system.

## What makes it unique

Not “AI writes code”.

That’s already common.

The unique idea is:

> **The repo teaches the agent how to work on the repo.**

So Cortex evolves these things over time:

| Evolves            | Example                                                            |
| ------------------ | ------------------------------------------------------------------ |
| Repo map           | “This service owns device updates.”                                |
| Architecture rules | “BFF must not orchestrate cross-service workflows.”                |
| Code style         | “Handlers use Result<T>, not exceptions.”                          |
| Test strategy      | “Every saga transition needs idempotency tests.”                   |
| Failure memory     | “This change previously caused read-only transaction error 25006.” |
| Tooling            | “Generate a NATS subject validator because this pattern repeats.”  |

## The “self-generating tool” idea

This is the best part.

Example:

```txt
Agent notices:
- It repeatedly needs to inspect C# handlers
- Existing grep is weak
- Roslyn extraction is missing message consumers

Agent proposes:
- Add tools/cortex-csharp-indexer
- Extract consumers, publishers, handlers, commands, events
- Output .cortex/artefacts/message-flow.json
- Add verification tests
```

That is genuinely powerful.

## Safety model

Use this rule:

```txt
AI may generate:
- analysis
- tools
- tests
- patches
- docs
- migration plans

AI may not directly:
- push to main
- rewrite architecture rules
- delete memory
- change production config
- change security/auth/payment code without explicit approval
```

## Minimal working simulation

Build this first:

```txt
cortex scan
cortex ask "what changed architecturally?"
cortex propose-tool "improve repo understanding"
cortex verify
cortex remember
```

### First prototype goal

Have it generate **one useful repo-specific tool**.

Example prompt:

```txt
You are Cortex running locally.

Goal:
Improve your future ability to understand this repository.

Input:
- Current repo tree
- Existing .cortex artefacts
- Recent git diff
- Build/test commands
- Known architecture rules

Task:
Propose exactly one new local analysis tool that would make future coding agents more accurate.

Constraints:
- The tool must be deterministic.
- It must not call an LLM.
- It must output JSON into .cortex/artefacts.
- It must include tests.
- It must not modify application runtime code.
```

## My blunt recommendation

Do **not** start with “self-evolving codebase”.

Start with:

> **self-improving repo intelligence with verified tool generation.**

That is much more credible, safer, and actually unique.

Your 3090 + Ollama setup is enough to simulate this well. Autotune may help reduce latency/KV overhead, but I’d treat its claims as experimental until you benchmark it yourself locally; the visible public claims I found are mostly community posts, not mature independent validation. ([Reddit][2])

[1]: https://ai.google.dev/gemma/docs/releases?utm_source=chatgpt.com "Gemma releases | Google AI for Developers"
[2]: https://www.reddit.com/r/LocalLLM/comments/1sydthb/reduce_ttft_by_40_consume_less_ram_and_drop_agent/?utm_source=chatgpt.com "Reduce TTFT by 40%, consume less RAM, and drop agent ..."


Exactly — then the right term is probably:

**human-approved self-improving codebase intelligence**

Not autonomous self-evolution.

The loop becomes:

```txt
observe → analyze → propose → generate patch/tool → verify → explain → human approves → merge → memory updates
```

The AI can “evolve” the support system around the repo, but **you remain the commit authority**.

Best framing:

> Cortex is not an autonomous coder.
> Cortex is a repo-native intelligence layer that continuously learns the codebase, proposes improvements, generates verified tooling, and updates its own working memory only after human-approved changes.

The important distinction:

| Unsafe version            | Good version                             |
| ------------------------- | ---------------------------------------- |
| AI changes code directly  | AI proposes patch                        |
| AI rewrites its own rules | AI proposes rule update                  |
| AI trusts its own output  | AI verifies with tests/build             |
| AI forgets history        | AI keeps accepted/rejected memory        |
| AI optimizes vaguely      | AI optimizes against explicit repo goals |

So your unique angle is:

> **A codebase that accumulates operational memory and engineering judgment over time.**

That is much stronger than “AI agent writes code.”
