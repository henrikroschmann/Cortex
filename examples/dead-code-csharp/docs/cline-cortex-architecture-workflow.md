# Cline Cortex Architecture Workflow

Use this workflow when Cline needs Cortex repository intelligence for `examples/dead-code-csharp`.

## Rules for Cline

- Use normal filesystem paths. Do not use `@workspace:`.
- Use the repo output directory `examples/dead-code-csharp/.cortex`, not `examples/dead-code-csharp.cortex`.
- Use full graph symbol ids for `trace-impact`, such as `csharp:DeadCodeSample.Domain.WorkItemService`.
- For architecture-only analysis, do not call `propose`; produce the report from Cortex artifacts and selected impact traces.
- A proposal id such as `prop_20260502T141922` is not a capability token.
- When calling `context` or `propose`, pass `--capability examples/dead-code-csharp/.cortex/capabilities/cline-architect.json`.

## Command Flow

From the Cortex repository root:

```powershell
cortex --version
```

Refresh graph and architecture artifacts:

```powershell
cortex analyze .\examples\dead-code-csharp --out .\examples\dead-code-csharp\.cortex --skip-repomix
```

Route the task:

```powershell
cortex skills route "analyze architecture of examples/dead-code-csharp" --repo .\examples\dead-code-csharp --mode plan
```

Load the selected skill. If routing selects a different architecture skill, use that returned skill id instead of `architecture-review`.

```powershell
cortex skills get "architecture-review" --task "analyze architecture of examples/dead-code-csharp" --repo .\examples\dead-code-csharp --mode plan
```

Build authorized context:

```powershell
cortex context "analyze architecture of examples/dead-code-csharp" --graph .\examples\dead-code-csharp\.cortex\graph --capability .\examples\dead-code-csharp\.cortex\capabilities\cline-architect.json --out .\examples\dead-code-csharp\.cortex\context\architecture-context.json
```

Trace concrete symbols using full graph ids:

```powershell
cortex trace-impact "csharp:DeadCodeSample.Domain.WorkItemService" --graph .\examples\dead-code-csharp\.cortex\graph --direction both --max-depth 4
```

## Evidence to Summarize

- `.cortex/repo_architecture.md`
- `.cortex/repo_entrypoints.json`
- `.cortex/repo_facts.json`
- `.cortex/repo_index.json`
- `.cortex/graph/nodes.json`
- `.cortex/graph/edges.json`
- Selected `trace-impact` output

Keep Cline's model context compact by summarizing large JSON outputs instead of pasting whole files.
