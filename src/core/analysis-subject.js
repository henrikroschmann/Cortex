import { captureSubject } from "./proposals/subject.js";

// Reuse the evidence subject algorithm; only metadata is published. This
// attests tracked/nonignored untracked file bytes, not ignored dependencies,
// external inputs, or hostile writers. No repository contents leave the process.
export function captureAnalysisSubject(repo) {
  const subject = captureSubject(repo);
  if (subject.status !== "bound") return {version:1,status:"unbound"};
  return {version:1,status:"bound",head:subject.head,digest:subject.digest,files:subject.files,bytes:subject.bytes};
}

export function sameAnalysisSubject(a,b) {
  return a?.version===1 && b?.version===1 && a.status==="bound" && b.status==="bound" &&
    /^[a-f0-9]{64}$/.test(a.digest) && a.digest===b.digest && a.head===b.head;
}
