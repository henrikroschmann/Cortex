import { relative } from "node:path";
import { Node, SyntaxKind } from "ts-morph";

// Match only declarations represented by graph symbol nodes. Do not guess by
// name: aliases, shadowing, external modules and dynamic dispatch matter.
function topLevelName(node) {
  if (!node) return null;
  if (Node.isFunctionDeclaration(node) && Node.isSourceFile(node.getParent())) return node.getName() || null;
  if (Node.isArrowFunction(node) || Node.isFunctionExpression(node)) {
    const declaration = node.getParent();
    if (Node.isVariableDeclaration(declaration) && Node.isIdentifier(declaration.getNameNode())) {
      const statement = declaration.getFirstAncestorByKind(SyntaxKind.VariableStatement);
      if (statement && Node.isSourceFile(statement.getParent())) return declaration.getName();
    }
  }
  return null;
}

export function collectResolvedCalls(file, repo, knownFiles) {
  const calls = [];
  let unresolved = 0, total = 0;
  const checker = file.getProject().getTypeChecker();
  for (const call of file.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    total++;
    const caller = call.getFirstAncestor(n => Node.isFunctionDeclaration(n) ||
      Node.isArrowFunction(n) || Node.isFunctionExpression(n) || Node.isMethodDeclaration(n) ||
      Node.isConstructorDeclaration(n) || Node.isGetAccessorDeclaration(n) || Node.isSetAccessorDeclaration(n));
    const source = topLevelName(caller);
    if (!source) { unresolved++; continue; }
    const expression = call.getExpression();
    // Direct identifiers only. Virtual/property dispatch is deliberately unknown.
    if (!Node.isIdentifier(expression)) { unresolved++; continue; }
    const symbol = expression.getSymbol();
    const targetSymbol = symbol?.getAliasedSymbol() || symbol;
    const declaration = checker.getResolvedSignature(call)?.getDeclaration();
    const name = topLevelName(declaration);
    const targetPath = declaration?.getSourceFile().getFilePath();
    if (!name || !targetPath || !knownFiles.has(targetPath) || !targetSymbol) {
      unresolved++; continue;
    }
    const targetDeclarations = targetSymbol.getDeclarations();
    const owner = Node.isArrowFunction(declaration) || Node.isFunctionExpression(declaration)
      ? declaration.getParent() : declaration;
    if (!targetDeclarations.some(d => d === owner)) { unresolved++; continue; }
    calls.push({ source, target: name, targetFile: relative(repo, targetPath).replaceAll("\\", "/"),
      line: file.getLineAndColumnAtPos(call.getStart()).line });
  }
  return { calls, coverage: { total, resolved: calls.length, unresolved } };
}
