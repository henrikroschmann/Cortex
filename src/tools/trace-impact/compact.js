import { traceImpact } from "./index.js";
import { estimateTokensFromBytes } from "../../core/context/token-estimator.js";

const size = value => Buffer.byteLength(JSON.stringify(value));
const short = (value,n=240) => typeof value==="string" ? value.slice(0,n) : null;

// Budget is a byte-ratio estimate, not model tokenizer usage. Keep exact IDs
// for navigation; omit an entry if it cannot fit, rather than truncating IDs.
export function compactImpact(graph,symbol,{maxDepth=2,direction="both",maxResults=20,budgetTokens=2000,maxEdges=3000,includeEvidence=true,minConfidence=0.1,strict=true}={}) {
  if(!Number.isInteger(maxResults)||maxResults<1||maxResults>100||
     !Number.isInteger(budgetTokens)||budgetTokens<256||budgetTokens>4000||
     typeof includeEvidence!=="boolean") throw Error("Invalid compact impact limits");
  const raw=traceImpact(graph,symbol,{maxDepth,direction,maxEdges,minConfidence,strict});
  const all=[...raw.directImpact,...raw.indirectImpact];
  const warningCounts=new Map();
  for(const w of raw.warnings)warningCounts.set(w,(warningCounts.get(w)||0)+1);
  const groupedWarnings=[...warningCounts].map(([message,count])=>count===1?message:`${message} (${count} occurrences)`);
  const out={symbol,direction,directImpact:[],indirectImpact:[],warnings:[],errors:[],
    riskLevel:all.length?raw.riskLevel:"unknown",confidence:raw.confidence,riskScope:"observed-paths-only",
    limits:{maxDepth,maxEdges,maxResults,budgetTokens},
    coverage:{examinedEdges:raw.traversal?.examinedEdges??0,discovered:all.length,returned:0,omitted:all.length,traversalTruncated:raw.traversal?.truncated??false,truncated:true},
    estimatedTokens:0,trust:"advisory"};
  const cap=budgetTokens*4;
  const fits=()=>size(out)+32<=cap;
  if(!fits()) throw Error("Impact request envelope exceeds budget");
  for(const error of raw.errors.slice(0,5)) {
    out.errors.push(short(error,160));if(!fits()){out.errors.pop();break;}
  }
  if(raw.errors.length&&!out.errors.length)out.errors.push("Impact rejected");
  // Include a few actionable warnings, with an explicit omission count.
  for(const warning of groupedWarnings.slice(0,6)){
    out.warnings.push(short(warning,180));if(!fits()){out.warnings.pop();break;}
  }
  out.coverage.warningCount=raw.warnings.length;
  out.coverage.distinctWarnings=groupedWarnings.length;
  out.coverage.omittedWarnings=groupedWarnings.length-out.warnings.length;
  out.coverage.validationErrors=graph.validation?.errors?.length??0;
  for(const item of all){
    if(out.coverage.returned>=maxResults)break;
    const node=graph.indexes?.nodesById?.[item.nodeId] || graph.nodes.find(n=>n.id===item.nodeId);
    const entry={nodeId:item.nodeId,name:short(node?.name),file:short(node?.file||node?.location?.file,500),
      depth:item.depth??1,via:item.via,confidence:item.confidence};
    if(includeEvidence)entry.path=item.path.map(edge=>({
      type:edge.type,from:edge.from,to:edge.to,traversal:edge.traversal,
      evidence:(edge.evidence||[]).slice(0,1).map(e=>({type:short(e.type,40),file:short(e.file,500),line:e.line,extractor:short(e.extractor,80)}))
    }));
    const target=entry.depth===1?out.directImpact:out.indirectImpact;
    target.push(entry);out.coverage.returned++;
    out.coverage.omitted=all.length-out.coverage.returned;
    if(!fits()){target.pop();out.coverage.returned--;out.coverage.omitted++;continue;}
  }
  out.coverage.truncated=out.coverage.traversalTruncated||out.coverage.omitted>0||out.coverage.omittedWarnings>0;
  if(out.riskLevel==="low"&&(out.coverage.truncated||out.coverage.validationErrors>0))out.riskLevel="unknown";
  // Even an untruncated result is limited to the requested depth, graph
  // coverage and confidence threshold; no proof of absence.
  out.estimatedTokens=estimateTokensFromBytes(size(out)+16);
  if(size(out)>cap||out.estimatedTokens>budgetTokens)throw Error("Compact impact envelope exceeded budget");
  return out;
}
