import fsExtra from "fs-extra";
const { existsSync, readJsonSync } = fsExtra;
import { resolve } from "path";
import { buildTokenHotspots, buildTokenLedger } from "../../core/context/reporting.js";

function readManifest(repoPath, outDir = ".cortex") {
  const manifestPath = resolve(repoPath, outDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    throw new Error(`manifest.json not found at ${manifestPath}`);
  }
  return { manifestPath, manifest: readJsonSync(manifestPath) };
}

export function registerTokenCommands(program) {
  const tokens = program
    .command("tokens")
    .description("Inspect artifact and tier token estimates");

  tokens
    .command("report")
    .option("--repo <path>", "repository path", ".")
    .option("--out <dir>", "analysis output directory", ".cortex")
    .action((options) => {
      const { manifest } = readManifest(options.repo, options.out);
      const ledger = buildTokenLedger(manifest);
      const hotspots = buildTokenHotspots(manifest);
      process.stdout.write(`${JSON.stringify({ ledger, hotspots }, null, 2)}\n`);
    });
}

export default {
  registerTokenCommands,
};
