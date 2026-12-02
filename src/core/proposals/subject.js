import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { lstatSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { isWithin } from "../security/paths.js";

export const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function git(root,args) {
  const result=spawnSync("git",["-C",root,...args],{encoding:"utf8",timeout:10000,maxBuffer:16*1024*1024});
  if (result.error || result.status!==0) throw Error("cannot enumerate Git subject");
  return result.stdout;
}

// Bounded, local content digest of tracked and nonignored untracked files.
// Generated Cortex artifacts, ignored inputs and external dependencies are not
// attested. Concurrent mutation and local record forgery are not prevented.
export function captureSubject(repoPath) {
  try {
    const root=realpathSync.native(resolve(repoPath));
    if(realpathSync.native(git(root,["rev-parse","--show-toplevel"]).trim())!==root) throw Error("repository root required");
    const head=git(root,["rev-parse","HEAD"]).trim();
    if(!/^[a-f0-9]{40,64}$/.test(head)) throw Error("unknown HEAD");
    const paths=[...new Set(git(root,["ls-files","-z","--cached","--others","--exclude-standard"]).split("\0").filter(p=>p&&p!==".cortex"&&!p.startsWith(".cortex/")))].sort();
    const hash=createHash("sha256");
    hash.update(JSON.stringify(["cortex-subject-v1",head]));
    let bytes=0;
    for(const path of paths){
      const full=join(root,path);
      if(!isWithin(root,full)) throw Error("invalid subject path");
      let stat;
      try{stat=lstatSync(full);}catch(error){if(error.code==="ENOENT"){hash.update(JSON.stringify([path,"deleted"]));continue;}throw error;}
      if(stat.isSymbolicLink()){
        hash.update(JSON.stringify([path,"symlink",readlinkSync(full)]));continue;
      }
      if(!stat.isFile() || !isWithin(root,realpathSync.native(full))) throw Error("unsupported subject entry");
      bytes+=stat.size;
      if(bytes>256*1024*1024) throw Error("subject exceeds 256 MiB digest limit");
      const content=readFileSync(full);
      if(content.length!==stat.size) throw Error("file changed while hashing");
      hash.update(JSON.stringify([path,stat.mode & 0o777,createHash("sha256").update(content).digest("hex")]));
    }
    return {status:"bound",root,head,digest:hash.digest("hex"),files:paths.length,bytes};
  }catch(error){return {status:"unbound",reason:error.message};}
}

export function evidenceBinding({before,after,plan,token}) {
  const status=before.status==="bound"&&after.status==="bound"
    ? (before.root===after.root&&before.digest===after.digest?"bound":"stale")
    : "unbound";
  return {version:1,status,subject:before,after,planDigest:digest(plan),policyDigest:digest(token),trust:"local-advisory"};
}

export function assertFreshEvidence(result, plan) {
  if(!result || result.status!=="pass" || !Array.isArray(result.results) || !result.results.length ||
     result.results.length!==plan.length || result.results.some((item,i)=>item.command!==plan[i] || item.status!==0 || item.outcome!=="passed")) throw Error("successful verification results required");
  const binding=result.binding;
  if(!binding || binding.version!==1 || binding.planDigest!==digest(plan)) throw Error("verification binding missing or plan changed");
  if(binding.status!=="bound") throw Error("verification subject is stale or unbound");
  const current=captureSubject(binding.subject.root);
  if(current.status!=="bound"||current.digest!==binding.subject.digest||current.root!==binding.subject.root) throw Error("verification subject changed; rerun verification");
  return binding;
}
