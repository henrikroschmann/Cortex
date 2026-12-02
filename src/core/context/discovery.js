import { estimateTokensFromBytes } from "./token-estimator.js";
const stop=new Set("a an and are as at be by can do does for from has have how i in into is it its of on or that the this to use was what when where which why will with investigate investigation fix debug failing failure error issue test tests".split(" "));
// Preserve complete alphanumeric identifiers (E2E, HTTP2), and also
// index their camel-case/acronym components for partial matches.
const words=text=>[...new Set((String(text??"").match(/[A-Za-z0-9]+/g)||[]).flatMap(word=>[
  word.toLowerCase(),...word.replace(/([A-Z]+)([A-Z][a-z])/g,"$1 $2").replace(/([a-z])([A-Z])/g,"$1 $2").split(" ").map(w=>w.toLowerCase())
]).filter(w=>w.length>=2&&w.length<=64))];
const terms=text=>words(text).filter(w=>!stop.has(w)).slice(0,24);
const cmp=(a,b)=>b.score-a.score||a.nodeId.localeCompare(b.nodeId);
const fileKey=file=>file.replaceAll("\\","/");
export function discoverTargets(graph,task,{maxResults=10,budgetTokens=1200}={}){
  if(typeof task!=="string"||task.length>4000||!Number.isInteger(maxResults)||maxResults<1||maxResults>30||
      !Number.isInteger(budgetTokens)||budgetTokens<256||budgetTokens>2000)throw Error("Invalid discovery request");
  const query=terms(task);
  const out={method:"lexical-graph-v2",terms:[...query],targets:[],scanned:0,matched:0,matchedFiles:0,truncated:false,estimatedTokens:0,trust:"advisory"};
  while(Buffer.byteLength(JSON.stringify(out))+192>budgetTokens*4&&out.terms.length)out.terms.pop();
  if(graph.lifecycle?.stale||graph.lifecycle?.dirty){out.warning="Graph is stale or dirty; rebuild before discovery.";out.estimatedTokens=estimateTokensFromBytes(Buffer.byteLength(JSON.stringify(out))+16);return out;}
  const docs=[],df=new Map();
  if(query.length)for(const node of graph.nodes||[]){
    if(!["symbol","file","api-endpoint","config-key","feature-flag"].includes(node.type))continue;
    if(out.scanned>=100000){out.truncated=true;break;}
    out.scanned++;
    const file=node.file||node.location?.file;
    if(typeof node.id!=="string"||typeof file!=="string")continue;
    const name=String(node.name||"");
    const nameTerms=new Set(words(node.type==="file"?file.split(/[\\/]/).at(-1):name));
    const fileTerms=new Set(words(file));
    const matched=query.filter(w=>nameTerms.has(w)||fileTerms.has(w));
    if(!matched.length)continue;
    for(const word of matched)df.set(word,(df.get(word)||0)+1);
    docs.push({node,file:fileKey(file),name,nameTerms,fileTerms,matched});
  }
  const byFile=new Map();
  for(const doc of docs){
    const {node,file,name,nameTerms,fileTerms,matched}=doc;
    // Inverse-document-frequency weighting: rare identifiers outrank
    // repeated infrastructure terms. Not BM25 or semantic inference.
    const score=matched.reduce((n,w)=>n+Math.log(1+(out.scanned+1)/((df.get(w)||0)+1))*((nameTerms.has(w)?4:0)+(fileTerms.has(w)?1:0)),0)+(node.type==="file"?0:1);
    const target={nodeId:node.id,name:name.slice(0,240),file,line:node.location?.startLine??null,type:node.type,score:Math.round(score*100)/100,matchedTerms:matched};
    const previous=byFile.get(file);
    if(!previous||cmp(target,previous)<0)byFile.set(file,target);
  }
  out.matched=docs.length;out.matchedFiles=byFile.size;
  for(const target of [...byFile.values()].sort(cmp).slice(0,maxResults)){
    out.targets.push(target);
    if(Buffer.byteLength(JSON.stringify(out))+192>budgetTokens*4){out.targets.pop();out.truncated=true;}
  }
  out.truncated ||= out.matchedFiles>out.targets.length;
  if(!out.targets.length)out.warning="No lexical match; provide concrete test name, symbol, route or error term. Use source inspection for uncovered files.";
  out.estimatedTokens=estimateTokensFromBytes(Buffer.byteLength(JSON.stringify(out))+16);
  if(out.estimatedTokens>budgetTokens)throw Error("Discovery envelope exceeds budget");
  return out;
}
