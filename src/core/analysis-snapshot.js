import { existsSync, mkdirSync, writeFileSync, readFileSync, renameSync, unlinkSync, openSync, closeSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";

const lockPath = root => join(root, ".analysis.lock");
export const contentDigest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");

// Single writer per analysis directory. A crashed writer leaves a lock;
// recovery must be explicit, never automatically steal another writer's lock.
export function acquireAnalysisLock(root) {
  mkdirSync(root, {recursive:true});
  const lock=lockPath(root);
  let fd;
  try { fd=openSync(lock,"wx",0o600); }
  catch(error) {
    if(error.code==="EEXIST") throw Error("Analysis directory is locked by another writer; check for an interrupted analysis");
    throw error;
  }
  const generationId=randomUUID();
  try { writeFileSync(fd,JSON.stringify({generationId,pid:process.pid})); }
  catch(error) { closeSync(fd); unlinkSync(lock); throw error; }
  closeSync(fd);
  let released=false;
  return {generationId,release(){
    if(released)return;
    const owner=JSON.parse(readFileSync(lock,"utf8"));
    if(owner.generationId!==generationId)throw Error("Analysis lock ownership changed");
    unlinkSync(lock);released=true;
  }};
}

export function assertAnalysisReadable(root) {
  if(existsSync(lockPath(root)))throw Error("Analysis publication in progress or interrupted; retry after verifying writer status");
}

export function publishJson(path, value) {
  mkdirSync(dirname(path),{recursive:true});
  const temporary=path+"."+randomUUID()+".tmp";
  try{
    writeFileSync(temporary,JSON.stringify(value,null,2),{flag:"wx",mode:0o600});
    renameSync(temporary,path);
  }finally{if(existsSync(temporary))unlinkSync(temporary);}
}

export function readPublishedManifest(path) {
  const root=dirname(resolve(path));
  assertAnalysisReadable(root);
  const manifest=JSON.parse(readFileSync(path,"utf8"));
  assertAnalysisReadable(root);
  return manifest;
}

// Drain siblings on failure before releasing the publication lock.
export async function finishParallel(tasks) {
  const results=await Promise.allSettled(tasks);
  const failed=results.find(result=>result.status==="rejected");
  if(failed)throw failed.reason;
  return results.map(result=>result.value);
}
