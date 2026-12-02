// Deterministic scoped lexical ranking, not embeddings or a semantic model.
// Apply only AFTER authorization and scope filtering.
const words = text => new Set(String(text||"").toLowerCase().match(/[\p{L}\p{N}_-]{2,}/gu)||[]);
export function rankMemory(entries,{query="",limit=20}={}){
  if(!Number.isSafeInteger(limit)||limit<1||limit>200)throw Error("memory limit must be 1..200");
  const terms=words(query);
  return entries.map((entry,index)=>{
    const claim=words(entry.claim);
    const scope=words((entry.scope||[]).join(" "));
    let score=0;
    for(const term of terms)score+=(claim.has(term)?2:0)+(scope.has(term)?1:0);
    return {entry,index,score};
  }).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,limit).map(x=>({...x.entry,retrieval_score:x.score}));
}
