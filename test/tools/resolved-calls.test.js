import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { generateGraph } from "../../src/core/graph/generate-graph.js";
import { traceImpact } from "../../src/tools/trace-impact/index.js";

test("resolved direct calls: same-file, aliased import, arrow, shadowing and unknown dispatch", t => {
  const repo = mkdtempSync(join(tmpdir(), "cortex-call-"));
  t.after(() => rmSync(repo, {recursive:true,force:true}));
  writeFileSync(join(repo,"lib.ts"), "export function add(x:number){return x+1;}\nexport const twice = (x:number)=>add(x)+add(x);");
  writeFileSync(join(repo,"main.ts"), "import {add as plus, twice} from './lib';\nexport function sum(){return plus(1)+twice(2);}\nexport function shadow(plus:(x:number)=>number){return plus(2);}\nexport function unknown(obj:{run:()=>void}){obj.run();}");
  const out=join(repo,"ast.json");
  const result=spawnSync(process.execPath,["src/tools/ast-ts/index.js","--repo",repo,"--out",out],{encoding:"utf8",timeout:30000});
  assert.equal(result.status,0,result.stderr);
  const signatures=JSON.parse(readFileSync(out,"utf8"));
  const graph=generateGraph({repoRoot:repo,signatures:{typescript:signatures}});
  const actual=new Set(graph.edges.filter(e=>e.type==="calls").map(e=>e.from+"->"+e.to));
  const expected=new Set([
    "typescript:lib.ts:twice->typescript:lib.ts:add",
    "typescript:main.ts:sum->typescript:lib.ts:add",
    "typescript:main.ts:sum->typescript:lib.ts:twice"
  ]);
  assert.deepEqual(actual,expected);
  assert.equal(graph.coverage.typescriptCalls.total,6);
  assert.equal(graph.coverage.typescriptCalls.resolved,4);
  assert.equal(graph.coverage.typescriptCalls.unresolved,2);
  const impact=traceImpact(graph,"typescript:lib.ts:add",{direction:"reverse"});
  assert.ok(impact.directImpact.some(item=>item.nodeId==="typescript:main.ts:sum"));
});
