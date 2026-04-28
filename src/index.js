#!/usr/bin/env node
"use strict";
// CJS entry point — forwards to the ESM source in index.mjs.
// Required because package.json lacks "type":"module" and bin must be a .js file.
import("./index.mjs").catch(err => {
    process.stderr.write(err.message + "\n");
    process.exit(1);
});
