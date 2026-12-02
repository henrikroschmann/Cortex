import { existsSync, lstatSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

export function isWithin(root, candidate) {
  const rel = relative(root, candidate);
  return rel !== "" && rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel);
}

export function recordDirectory(root, id) {
  if (typeof id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id)) throw Error("invalid record identifier");
  const base = resolve(root);
  const target = resolve(base, id);
  if (!isWithin(base, target)) throw Error("record path outside root");
  if (existsSync(target) && (lstatSync(target).isSymbolicLink() || !isWithin(realpathSync(base), realpathSync(target)))) throw Error("record path outside root or symlink");
  return target;
}

// Existing artifact paths only; no reading through a symlink outside the root.
export function existingArtifact(root, path) {
  const base = realpathSync(root);
  const target = realpathSync(resolve(root, path));
  if (!isWithin(base, target)) throw Error("artifact path outside analysis root");
  return target;
}
