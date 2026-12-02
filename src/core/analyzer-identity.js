import { readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root=realpathSync.native(fileURLToPath(new URL("../../",import.meta.url)));
export const ANALYZER_CONTRACT="semantic-source-v1";
export function analyzerIdentity(){
  const pkg=JSON.parse(readFileSync(join(root,"package.json"),"utf8"));
  const git=args=>spawnSync("git",["-C",root,...args],{encoding:"utf8",timeout:5000,windowsHide:true});
  let revision=null;
  try{
    const top=git(["rev-parse","--show-toplevel"]);
    if(top.status===0&&realpathSync.native(top.stdout.trim())===root){
      const head=git(["rev-parse","HEAD"]);
      if(head.status===0&&/^[a-f0-9]{40,64}$/.test(head.stdout.trim()))revision=head.stdout.trim();
    }
  }catch{}
  return {contract:ANALYZER_CONTRACT,revision,packageVersion:pkg.version};
}
export function sameAnalyzerIdentity(a,b){
  return Boolean(a&&b&&a.contract===b.contract&&a.revision===b.revision&&a.packageVersion===b.packageVersion);
}
