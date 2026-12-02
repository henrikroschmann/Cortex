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

test("compiler-backed class calls preserve receiver identity and distinguish external and unsupported calls",t=>{
 const repo=mkdtempSync(join(tmpdir(),"cortex-ts-members-"));t.after(()=>rmSync(repo,{recursive:true,force:true}));
 writeFileSync(join(repo,"service.ts"),"export class Service { run(x:number){return this.helper(x);} private helper(x:number){return x+1;} static create(){return new Service();} action=(x:number)=>this.run(x); } export class Other { run(x:number){return x;} }");
 writeFileSync(join(repo,"client.ts"),"import {Service,Other} from './service'; export function start(s:Service,o:Other){console.log('start'); return s.run(1)+o.run(2)+s.action(3)+Service.create().run(4);} export function unknown(o:{run:()=>void}){o.run();}");
 const out=join(repo,"ast.json");
 const result=spawnSync(process.execPath,["src/tools/ast-ts/index.js","--repo",repo,"--out",out],{encoding:"utf8",timeout:30000});
 assert.equal(result.status,0,result.stderr);
 const graph=generateGraph({repoRoot:repo,signatures:{typescript:JSON.parse(readFileSync(out,"utf8"))}});
 const id=(file,name)=>"typescript:"+file+":"+name;
 const expected=[
 ["service.ts","Service#instance.run","service.ts","Service#instance.helper"],
 ["service.ts","Service#instance.action","service.ts","Service#instance.run"],
 ["client.ts","start","service.ts","Service#instance.run"],
 ["client.ts","start","service.ts","Other#instance.run"],
 ["client.ts","start","service.ts","Service#instance.action"],
 ["client.ts","start","service.ts","Service#static.create"]
 ].map(([sf,s,tf,t])=>({type:"calls",from:id(sf,s),to:id(tf,t)}));
 const actual=graph.edges.filter(e=>e.type==="calls");
 const key=e=>e.from+"->"+e.to;
 assert.deepEqual(new Set(actual.map(key)),new Set(expected.map(key)));
 const c=graph.coverage.typescriptCalls;
 assert.equal(c.total,c.resolved+c.unresolved);
 assert.equal(c.unresolved,c.externalResolved+c.dynamic+c.unsupported+c.unresolvedSymbol+c.unclassified);
 assert.ok(c.memberDispatch>0);
 assert.ok(c.externalResolved>0);
 assert.ok(c.unsupported>0);
});
