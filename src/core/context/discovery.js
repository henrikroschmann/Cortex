import { estimateTokensFromBytes } from "./token-estimator.js";
const stop=new Set("a an and are as at be by can do does for from has have how i in into is it its of on or that the this to use was what when where which why will with investigate investigation fix debug failing failure error issue test tests".split(" "));
const words=text=>String(text??"").replace(/([a-z0-9])([A-Z])/g,"$1 $2").toLowerCase().match(/[a-z0-9]{2,}/g)||[];
const terms=text=>[...new Set(words(text).filter(w=>w.length<=64&&!stop.has(w)))].slice(0,24);
const cmp=(a,b)=>b.score-a.score||a.nodeId.localeCompare(b.nodeId);
export function discoverTargets(graph,task,{maxResults=10,budgetTokens=1200}={}){
  if(typeof task!=="string"||task.length>4000||!Number.isInteger(maxResults)||maxResults<1||maxResults>30||
      !Number.isInteger(budgetTokens)||budgetTokens<256||budgetTokens>2000)throw Error("Invalid discovery request");
  const query=terms(task);
  const out={method:"lexical-graph-v1",terms:query,targets:[],scanned:0,matched:0,truncated:false,estimatedTokens:0,trust:"advisory"};
  while(Buffer.byteLength(JSON.stringify(out))+192>budgetTokens*4&&out.terms.length)out.terms.pop();
  if(graph.lifecycle?.stale||graph.lifecycle?.dirty){out.warning="Graph is stale or dirty; rebuild before discovery.";out.estimatedTokens=estimateTokensFromBytes(Buffer.byteLength(JSON.stringify(out))+16);return out;}
  const ranked=[];
  if(query.length)for(const node of graph.nodes||[]){
    if(!["symbol","file","api-endpoint","config-key","feature-flag"].includes(node.type))continue;
    if(out.scanned>=100000){out.truncated=true;break;}
    out.scanned++;
    const file=node.file||node.location?.file;
    if(typeof node.id!=="string"||typeof file!=="string")continue;
    const name=String(node.name||"");
    const nameTerms=new Set(words(name)),fileTerms=new Set(words(file));
    const matched=query.filter(w=>nameTerms.has(w)||fileTerms.has(w));
    if(!matched.length)continue;
    const score=matched.reduce((n,w)=>n+(nameTerms.has(w)?4:0)+(fileTerms.has(w)?2:0),0)+
      (node.type==="file"?0:1)+(query.length>1&&matched.length===query.length?4:0);
    out.matched++;
    ranked.push({nodeId:node.id,name:name.slice(0,240),file,line:node.location?.startLine??null,type:node.type,score,matchedTerms:matched});
    ranked.sort(cmp);if(ranked.length>maxResults)ranked.pop();
  }
  // Exact graph IDs, no inferred call relationships or source contents.
  for(const target of ranked){
    out.targets.push(target);
    if(Buffer.byteLength(JSON.stringify(out))+192>budgetTokens*4){out.targets.pop();out.truncated=true;}
  }
  out.truncated ||= out.matched>out.targets.length;
  if(!out.targets.length)out.warning="No lexical match; provide concrete test name, symbol, route or error term. Use source inspection for uncovered files.";
  out.estimatedTokens=estimateTokensFromBytes(Buffer.byteLength(JSON.stringify(out))+16);
  if(out.estimatedTokens>budgetTokens)throw Error("Discovery envelope exceeds budget");
  return out;
}
