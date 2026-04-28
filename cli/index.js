#!/usr/bin/env node

import("../src/index.mjs").catch(err => {
  process.stderr.write(`${err.message}\n`);
  process.exit(1);
});

