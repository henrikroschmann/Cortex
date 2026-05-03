import { getCapabilitiesReport } from "../../core/capabilities-report.js";

export function registerCapabilitiesCommands(program) {
  program
    .command("capabilities")
    .description("Report implemented, preview, and target runtime capabilities")
    .action(() => {
      process.stdout.write(`${JSON.stringify(getCapabilitiesReport(), null, 2)}\n`);
    });
}
