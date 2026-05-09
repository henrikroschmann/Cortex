#!/usr/bin/env node

import { Command } from "commander";
import pkgJson from "../../package.json" with { type: "json" };
const { version } = pkgJson;

import { registerAnalyzeCommands } from "./commands/analyze.js";
import { registerCapabilitiesCommands } from "./commands/capabilities.js";
import { registerCompliancePlanningCommands } from "./commands/compliance-planning.js";
import { registerContextCommands } from "./commands/context.js";
import { registerEvalCommands } from "./commands/eval.js";
import { registerGraphContextCommands } from "./commands/graph-context.js";
import { registerPatternCommands } from "./commands/patterns.js";
import { registerProposalMemoryCommands } from "./commands/proposal-memory.js";
import { registerTokenCommands } from "./commands/tokens.js";
import { registerUiCommands } from "./commands/ui.js";
import { registerMcpCommands } from "./commands/mcp.js";

export function createProgram() {
  const program = new Command();

  program
    .name("cortex")
    .description("Portable repo intelligence generator")
    .version(version);

  registerCapabilitiesCommands(program);
  registerUiCommands(program);
  registerAnalyzeCommands(program);
  registerGraphContextCommands(program);
  registerContextCommands(program);
  registerProposalMemoryCommands(program);
  registerCompliancePlanningCommands(program);
  registerPatternCommands(program);
  registerTokenCommands(program);
  registerEvalCommands(program);
  registerMcpCommands(program);

  return program;
}

export function runCli(argv = process.argv) {
  createProgram().parse(argv);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli();
}
