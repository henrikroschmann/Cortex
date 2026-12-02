import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { assertAnalysisReadable, contentDigest } from "../analysis-snapshot.js";
import { buildIndexes } from "./build-indexes.js";

const read = (path,fallback) => existsSync(path) ? JSON.parse(readFileSync(path,"utf8")) : fallback;

export function readGraphSnapshot(graphDir) {
  const dir=resolve(graphDir),root=dirname(dir);
  const path=join(dir,"manifest.json");
  assertAnalysisReadable(root);
  const manifest=read(path,null);
  if(!manifest && (existsSync(join(dir,"nodes.json"))||existsSync(join(dir,"edges.json")))) throw Error("Graph publication incomplete: manifest missing");
  const metadata=manifest||{};
  const nodes=read(join(dir,"nodes.json"),[]);
  const edges=read(join(dir,"edges.json"),[]);
  const indexes=read(join(dir,"indexes.json"),metadata.artifactDigests?null:buildIndexes(nodes,edges,{dirtyNodes:metadata.dirtyNodes||[]}));
  assertAnalysisReadable(root);
  if(contentDigest(read(path,null))!==contentDigest(manifest))throw Error("Graph publication changed during read");
  if(metadata.generationId){
    if(!metadata.artifactDigests)throw Error("Graph integrity metadata missing");
    for(const [key,value] of Object.entries({nodes,edges,indexes})){
      if(value===null||contentDigest(value)!==metadata.artifactDigests[key])throw Error("Graph artifact integrity mismatch: "+key);
    }
    const rootManifest=read(join(root,"manifest.json"),null);
    if(rootManifest?.generationId!==metadata.generationId)throw Error("Graph generation is not published by root manifest");
    if(contentDigest(rootManifest.sourceSubject??null)!==contentDigest(metadata.sourceSubject??null))throw Error("Graph and root subject binding mismatch");
    if(contentDigest(rootManifest.analyzer??null)!==contentDigest(metadata.analyzer??null))throw Error("Graph and root analyzer identity mismatch");
    assertAnalysisReadable(root);
  }
  return {nodes,edges,indexes,manifest:metadata,integrity:metadata.generationId?"checked":"legacy-unverified"};
}
