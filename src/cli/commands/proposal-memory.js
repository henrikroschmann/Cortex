import { createProposalSkeleton, getProposalStatus, readProposal, runProposalVerification, updateProposalApproval } from "../../core/proposal.js";
import { acceptMemory, invalidateMemoryEntry, listMemory, refreshMemory, rejectMemory, reviewMemory } from "../../core/approved-memory.js";
import { validatePatch } from "../../core/patch-validation.js";

export function registerProposalMemoryCommands(program) {
  program
    .command("propose <task>")
    .description("Create an evidence-first proposal skeleton")
    .requiredOption("--target <symbol>", "target graph symbol id")
    .option("--graph <dir>", "graph directory", ".cortex/graph")
    .option("--capability <file>", "capability token JSON file")
    .option("--out <file>", "proposal output file")
    .option("--out-dir <dir>", "proposal directory root")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .option("--max-depth <n>", "maximum trace-impact traversal depth", value => Number.parseInt(value, 10), 4)
    .option("--min-confidence <n>", "minimum path confidence", value => Number.parseFloat(value), 0.1)
    .option("--direction <mode>", "trace-impact traversal direction: forward, reverse, or both", "both")
    .action((task, options) => {
      try {
        const proposal = createProposalSkeleton({
          task,
          target: options.target,
          graphDir: options.graph,
          capabilityPath: options.capability,
          out: options.out,
          outDir: options.outDir,
          actor: options.actor,
          maxDepth: options.maxDepth,
          minConfidence: options.minConfidence,
          direction: options.direction,
        });

        process.stdout.write(`${JSON.stringify(proposal, null, 2)}\n`);
        if (proposal.type === "insufficient_evidence" || proposal.type === "policy_blocked") {
          process.exitCode = 1;
        }
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const proposal = program
    .command("proposal")
    .description("Manage proposal lifecycle");

  proposal
    .command("get <proposalId>")
    .description("Read proposal lifecycle artifacts from disk")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .action((proposalId, options) => {
      try {
        const result = readProposal({ proposalsDir: options.proposals, proposalId });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  proposal
    .command("status <proposalId>")
    .description("Show proposal approval and verification status")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .action((proposalId, options) => {
      try {
        const result = getProposalStatus({ proposalsDir: options.proposals, proposalId });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  proposal
    .command("approve-scope <proposalId>")
    .description("Record scope approval for a proposal")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--actor <actor>", "approver actor id", "human:cli")
    .option("--notes <text>", "review notes")
    .action((proposalId, options) => {
      try {
        const result = updateProposalApproval({
          proposalsDir: options.proposals,
          proposalId,
          status: "scope_approved",
          decision: "approved",
          decidedBy: options.actor,
          notes: options.notes || "Scope approved.",
          memoryUpdateAllowed: false,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  proposal
    .command("approve-plan <proposalId>")
    .description("Record plan approval and enable memory updates")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--actor <actor>", "approver actor id", "human:cli")
    .option("--notes <text>", "review notes")
    .action((proposalId, options) => {
      try {
        const result = updateProposalApproval({
          proposalsDir: options.proposals,
          proposalId,
          status: "approved",
          decision: "approved",
          decidedBy: options.actor,
          notes: options.notes || "Plan approved.",
          memoryUpdateAllowed: true,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  proposal
    .command("reject <proposalId>")
    .description("Reject a proposal")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--actor <actor>", "reviewer actor id", "human:cli")
    .option("--reason <text>", "rejection reason")
    .action((proposalId, options) => {
      try {
        const result = updateProposalApproval({
          proposalsDir: options.proposals,
          proposalId,
          status: "rejected",
          decision: "rejected",
          decidedBy: options.actor,
          reason: options.reason || "Human reviewer rejected proposal.",
          memoryUpdateAllowed: false,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  proposal
    .command("verify <proposalId>")
    .description("Run proposal verification commands")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--repo <path>", "repository root for verification", ".")
    .option("--capability <file>", "capability token JSON file")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .option("--timeout <ms>", "command timeout in milliseconds", value => Number.parseInt(value, 10), 120000)
    .action((proposalId, options) => {
      try {
        const result = runProposalVerification({
          proposalsDir: options.proposals,
          proposalId,
          repoPath: options.repo,
          capabilityPath: options.capability,
          actor: options.actor,
          timeoutMs: options.timeout,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const memory = program
    .command("memory")
    .description("Manage human-approved Cortex memory");

  memory
    .command("accept <proposalId>")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .option("--capability <file>", "capability token JSON file")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .action((proposalId, options) => {
      try {
        const result = acceptMemory({
          proposalId,
          proposalsDir: options.proposals,
          memoryDir: options.memory,
          capabilityPath: options.capability,
          actor: options.actor,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  memory
    .command("reject <proposalId>")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .option("--capability <file>", "capability token JSON file")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .action((proposalId, options) => {
      try {
        const result = rejectMemory({
          proposalId,
          proposalsDir: options.proposals,
          memoryDir: options.memory,
          capabilityPath: options.capability,
          actor: options.actor,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  memory
    .command("list")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .action((options) => {
      try {
        const result = listMemory({ memoryDir: options.memory });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  memory
    .command("invalidate <entryId>")
    .description("Invalidate an accepted memory entry")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .option("--reason <text>", "invalidation reason", "invalidated by reviewer")
    .option("--actor <actor>", "reviewer actor id", "human:cli")
    .option("--capability <file>", "capability token JSON file")
    .action((entryId, options) => {
      try {
        const result = invalidateMemoryEntry({
          entryId,
          memoryDir: options.memory,
          reason: options.reason,
          invalidatedBy: options.actor,
          capabilityPath: options.capability,
          actor: options.actor,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  memory
    .command("review")
    .description("Review accepted memory entries and surface due or invalidated entries")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .action((options) => {
      try {
        const result = reviewMemory({ memoryDir: options.memory });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  memory
    .command("refresh")
    .description("Refresh memory staleness against the current graph")
    .option("--memory <dir>", "approved memory directory", ".cortex/memory")
    .option("--graph <dir>", "graph directory", ".cortex/graph")
    .action((options) => {
      try {
        const result = refreshMemory({ memoryDir: options.memory, graphDir: options.graph });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });

  const patch = program
    .command("patch")
    .description("Validate proposed patches before generation/apply workflows exist");

  patch
    .command("validate")
    .description("Validate a diff against proposal scope and capability constraints")
    .requiredOption("--proposal <id>", "proposal id")
    .requiredOption("--diff <file>", "diff or patch file")
    .option("--proposals <dir>", "proposal directory root", ".cortex/proposals")
    .option("--capability <file>", "capability token JSON file")
    .option("--actor <actor>", "actor id; defaults to token actor")
    .option("--out <file>", "validation output file")
    .action((options) => {
      try {
        const result = validatePatch({
          proposalsDir: options.proposals,
          proposalId: options.proposal,
          diff: options.diff,
          capabilityPath: options.capability,
          actor: options.actor,
          out: options.out,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        if (result.status === "blocked") process.exitCode = 1;
      } catch (err) {
        process.stderr.write(`ERROR ${err.message}\n`);
        process.exit(1);
      }
    });
}
