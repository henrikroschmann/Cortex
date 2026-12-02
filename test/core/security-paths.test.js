import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { recordDirectory, existingArtifact } from "../../src/core/security/paths.js";
test("record identifiers cannot traverse or use absolute paths", t => {
  const root = mkdtempSync(join(tmpdir(),"cortex-paths-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  assert.equal(recordDirectory(root,"prop_abc"),join(root,"prop_abc"));
  for (const id of ["../elsewhere","/tmp/elsewhere","..","a/b","a\\b","C:\\temp"]) assert.throws(()=>recordDirectory(root,id));
});
test("artifact containment rejects external files and symlink escapes", t => {
  const root = mkdtempSync(join(tmpdir(),"cortex-artifacts-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const brain=join(root,"brain"); mkdirSync(brain);
  writeFileSync(join(root,"private.txt"),"fixture");
  writeFileSync(join(brain,"allowed.txt"),"fixture");
  assert.equal(existingArtifact(brain,"allowed.txt"),join(brain,"allowed.txt"));
  assert.throws(()=>existingArtifact(brain,"../private.txt"));
  if(process.platform!=="win32"){
    symlinkSync(join(root,"private.txt"),join(brain,"link"));
    assert.throws(()=>existingArtifact(brain,"link"));
  }
});
