# Graph-Walk Context Optimization Playbook

## Summary

Add a second playbook focused on Cortex as an LLM context optimization tool. This playbook will show how to use the repo graph and `trace-impact` output to produce a compact, action-oriented context packet for an LLM before creating a proposal.

The existing v0.1.1 playbook remains the policy and memory lifecycle demo. The new playbook becomes the “how Cortex helps an LLM understand where to act” demo.

## Key Changes

- Add `docs/playbooks/cortex-graph-walk-context-optimization.md`.
- Add an example task file under `examples/task-service/tasks/change-completion-policy.md`.
- Use the existing `examples/task-service` project and existing CLI commands; no runtime feature changes required.
- Link the new playbook from `README.md` and the existing v0.1.1 playbook.
- Keep generated `.cortex/` output ignored.

## Playbook Flow

1. Analyze the example project with `--skip-repomix`.

2. Choose a concrete target symbol:

   `typescript:src/domain/task-service.ts:completeTask`

3. Run `trace-impact` and save the result as an impact report.

4. Inspect the graph-walk result as an LLM planning input:
   - target symbol
   - directly impacted files
   - upstream callers
   - downstream dependencies
   - event/subscriber paths
   - risk reasons
   - weak-confidence warnings

5. Build a context pack with `planner-full.json`.

6. Derive an “LLM action packet” from the graph-walk output:
   - likely edit files
   - likely review-only files
   - related tests or scenario files
   - risk notes
   - verification commands
   - suggested implementation order

7. Show a prompt template for giving the action packet to an LLM without dumping the whole repo.

8. Create a proposal directory after the graph-walk planning step.

9. Compare the result against the policy/memory playbook:
   - this playbook optimizes context for action
   - the v0.1.1 preview playbook governs proposal approval and memory

## Test Plan

- Add a smoke test for the graph-walk playbook path:
  - analyze `examples/task-service`
  - run `trace-impact` for `completeTask`
  - assert impact output includes `task-store`, `task-policy`, and `task-events`
  - generate a context pack with `planner-full.json`
- Do not test manual LLM prompting.
- Do not commit generated `.cortex/` artifacts.

## Assumptions

- This is documentation and example workflow work only.
- The new playbook should demonstrate Cortex’s current graph-walking capabilities without inventing a new CLI command.
- A future release may add a first-class `cortex context optimize` command, but that is outside this playbook unless explicitly requested.
