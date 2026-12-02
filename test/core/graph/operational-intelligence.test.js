import test from "node:test";
import assert from "node:assert/strict";
import { buildIndexes } from "../../../src/core/graph/build-indexes.js";
import { traceImpact } from "../../../src/tools/trace-impact/index.js";
import { compactImpact } from "../../../src/tools/trace-impact/compact.js";
import { discoverTargets } from "../../../src/core/context/discovery.js";

function fixture(count=10){
 const nodes=[{id:"symbol:gateway",type:"symbol",name:"UploadGateway",file:"src/gateway.ts"}];
 const edges=[];
 for(let i=0;i<count;i++){
   const id="symbol:consumer"+i;
   nodes.push({id,type:"symbol",name:"UploadConsumer"+i,file:"src/consumer"+i+".ts"});
   for(let j=0;j<3;j++)edges.push({id:"edge:"+i+":"+j,type:"calls",from:"symbol:gateway",to:id,confidence:0.9,evidence:[{type:"ast",file:"src/gateway.ts",line:i+1,extractor:"fixture",reason:"x".repeat(200)}]});
 }
 nodes.push({id:"symbol:feature",type:"symbol",name:"UploadFeatureEnabled",file:"src/config/feature.ts"});
 nodes.push({id:"symbol:unrelated",type:"symbol",name:"InvoiceTotal",file:"src/invoice.ts"});
 return {nodes,edges,indexes:buildIndexes(nodes,edges),lifecycle:{}};
}
test("dense fanout returns unique, bounded compact results with omissions",()=>{
 const graph=fixture(1000);
 const result=compactImpact(graph,"symbol:gateway",{maxEdges:200,maxDepth:2,maxResults:20,budgetTokens:2000});
 assert.deepEqual(result.errors,[]);
 const ids=[...result.directImpact,...result.indirectImpact].map(x=>x.nodeId);
 assert.ok(ids.length>0&&ids.length<=20);
 assert.equal(new Set(ids).size,ids.length);
 assert.equal(result.coverage.examinedEdges,200);
 assert.equal(result.coverage.traversalTruncated,true);
 assert.equal(result.coverage.truncated,true);
 assert.equal(result.coverage.omitted,result.coverage.discovered-result.coverage.returned);
 assert.ok(result.estimatedTokens<=2000);
 assert.ok(Buffer.byteLength(JSON.stringify(result))<=8000);
 assert.ok(result.directImpact[0].path[0].evidence[0].line>0);
 const reverse=compactImpact(graph,ids[0],{direction:"reverse",maxDepth:1,includeEvidence:false});
 assert.ok(reverse.directImpact.some(x=>x.nodeId==="symbol:gateway"));
 assert.equal(reverse.directImpact[0].path,undefined);
});
test("duplicate edges collapse and strict freshness is preserved",()=>{
 const graph=fixture(5);
 const raw=traceImpact(graph,"symbol:gateway",{direction:"forward"});
 assert.equal(raw.directImpact.length,5);
 const result=compactImpact({...graph,lifecycle:{stale:true}},"symbol:gateway");
 assert.ok(result.errors.includes("stale graph"));
 assert.equal(result.directImpact.length,0);
});
test("lexical discovery ranks exact feature terms and returns actual graph IDs",()=>{
 const graph=fixture(40);
 const result=discoverTargets(graph,"Investigate UploadFeatureEnabled flag failure",{maxResults:3,budgetTokens:1200});
 assert.equal(result.targets[0].nodeId,"symbol:feature");
 assert.ok(result.targets.every(x=>graph.nodes.some(n=>n.id===x.nodeId)));
 assert.ok(result.targets.length<=3);
 assert.ok(result.estimatedTokens<=1200);
 assert.equal(result.truncated,true);
 assert.deepEqual(discoverTargets(graph,"no known xyzzy").targets,[]);
 assert.deepEqual(discoverTargets({...graph,lifecycle:{stale:true}},"upload").targets,[]);
});
test("small discovery budget bounds long query envelope",()=>{
 const graph=fixture(10);
 const task=Array.from({length:24},(_,i)=>"long"+i+"x".repeat(50)).join(" ");
 const result=discoverTargets(graph,task,{budgetTokens:256});
 assert.ok(result.estimatedTokens<=256);
 assert.ok(Buffer.byteLength(JSON.stringify(result))<=1024);
});
