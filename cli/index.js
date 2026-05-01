#!/usr/bin/env node

import("../src/cli.mjs").then(module => {
  module.runCli();
}).catch(err => {
  process.stderr.write(`${err.message}\n`);
  process.exit(1);
});
