import { estimateTokensFromBytes } from "./token-estimator.js";
import { buildTierBudget } from "./budget-profile.js";

// Manifest contains its own byte count. Iterate to a fixed point before
// publication, including all final provenance fields. Fail rather than lie
// about a zero-byte artifact. Derived standalone reports are prepublication
// estimates; the manifest is authoritative for subsequent selection.
export function finalizeManifestAccounting(manifest){
  const self=manifest.artifacts?.manifest;
  if(!self)return manifest;
  for(let i=0;i<24;i++){
    const bytes=Buffer.byteLength(JSON.stringify(manifest,null,2));
    self.sizeBytes=bytes;self.estimatedTokens=estimateTokensFromBytes(bytes);
    for(const [tier,data] of Object.entries(manifest.contextTiers)){
      data.sizeBytes=data.artifacts.reduce((n,key)=>n+(manifest.artifacts[key]?.sizeBytes??0),0);
      data.estimatedTokens=data.artifacts.reduce((n,key)=>n+(manifest.artifacts[key]?.estimatedTokens??0),0);
      data.budget=buildTierBudget(manifest,tier);
    }
    manifest.repoTokenTotals.allArtifacts=Object.values(manifest.artifacts).reduce((n,a)=>n+(a.estimatedTokens??0),0);
    manifest.repoTokenTotals.tier5Full=manifest.contextTiers["tier-5-full"]?.estimatedTokens??0;
    manifest.repoTokenTotals.tier4Review=manifest.contextTiers["tier-4-review"]?.estimatedTokens??0;
    manifest.tierTokenTotals=Object.fromEntries(Object.entries(manifest.contextTiers).map(([k,v])=>[k,v.estimatedTokens]));
    if(Buffer.byteLength(JSON.stringify(manifest,null,2))===bytes)return manifest;
  }
  throw Error("Manifest accounting did not converge");
}
