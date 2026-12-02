import { relative } from "node:path";
import { Node, SyntaxKind } from "ts-morph";

// Match exact declarations represented by graph nodes. Class method/property
// resolution denotes the compiler-selected declaration, not runtime dispatch.
function callable(node) {
  if (!node) return null;
  if (Node.isFunctionDeclaration(node) && Node.isSourceFile(node.getParent()) && node.getName() && node.getBody()) {
    return {name:node.getName(),owner:node,dispatch:"direct"};
  }
  if (Node.isMethodDeclaration(node)) {
    const cls=node.getParent();
    if(Node.isClassDeclaration(cls)&&Node.isSourceFile(cls.getParent())&&cls.getName()&&node.getBody()&&Node.isIdentifier(node.getNameNode())){
      return {name:cls.getName()+"#"+(node.isStatic()?"static":"instance")+"."+node.getName(),owner:node,dispatch:node.isStatic()?"direct":"declared-member"};
    }
  }
  if (Node.isArrowFunction(node) || Node.isFunctionExpression(node)) {
    const declaration = node.getParent();
    if (Node.isVariableDeclaration(declaration) && Node.isIdentifier(declaration.getNameNode())) {
      const statement = declaration.getFirstAncestorByKind(SyntaxKind.VariableStatement);
      if (statement && Node.isSourceFile(statement.getParent())) return {name:declaration.getName(),owner:declaration,dispatch:"direct"};
    }
    if(Node.isPropertyDeclaration(declaration)&&Node.isIdentifier(declaration.getNameNode())){
      const cls=declaration.getParent();
      if(Node.isClassDeclaration(cls)&&Node.isSourceFile(cls.getParent())&&cls.getName())return {name:cls.getName()+"#"+(declaration.isStatic()?"static":"instance")+"."+declaration.getName(),owner:declaration,dispatch:declaration.isStatic()?"direct":"declared-member"};
    }
  }
  return null;
}

export function collectClassCallables(file) {
  const values=[];
  for(const cls of file.getClasses()){
    for(const method of cls.getMethods()){
      const item=callable(method);
      if(item)values.push({name:item.name,line:file.getLineAndColumnAtPos(method.getStart()).line,kind:"method"});
    }
    for(const property of cls.getProperties()){
      const item=callable(property.getInitializer());
      if(item)values.push({name:item.name,line:file.getLineAndColumnAtPos(property.getStart()).line,kind:"property-callable"});
    }
  }
  const counts=new Map();
  for(const item of values)counts.set(item.name,(counts.get(item.name)||0)+1);
  return values.filter(item=>counts.get(item.name)===1);
}

export function collectResolvedCalls(file, repo, knownFiles) {
  const calls = [];
  const coverage={total:0,resolved:0,unresolved:0,internalDirect:0,memberDispatch:0,externalResolved:0,dynamic:0,unsupported:0,unresolvedSymbol:0};
  const checker = file.getProject().getTypeChecker();
  const unknown=kind=>{coverage[kind]++;coverage.unresolved++;};
  for (const call of file.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    coverage.total++;
    const caller = call.getFirstAncestor(n => Node.isFunctionDeclaration(n) ||
      Node.isArrowFunction(n) || Node.isFunctionExpression(n) || Node.isMethodDeclaration(n) ||
      Node.isConstructorDeclaration(n) || Node.isGetAccessorDeclaration(n) || Node.isSetAccessorDeclaration(n));
    const source = callable(caller);
    if (!source) { unknown("unsupported"); continue; }
    const expression = call.getExpression();
    if (!Node.isIdentifier(expression)&&!Node.isPropertyAccessExpression(expression)) { unknown("dynamic"); continue; }
    const symbol = expression.getSymbol();
    const targetSymbol = symbol?.getAliasedSymbol() || symbol;
    const declaration = checker.getResolvedSignature(call)?.getDeclaration();
    const targetPath = declaration?.getSourceFile().getFilePath();
    if(!declaration||!targetPath||!targetSymbol){unknown("unresolvedSymbol");continue;}
    if(!knownFiles.has(targetPath)){
      const rel=relative(repo,targetPath).replaceAll("\\","/");
      unknown(rel.startsWith("../")||rel.includes("/node_modules/")||rel.startsWith("node_modules/")?"externalResolved":"unsupported");continue;
    }
    const target = callable(declaration);
    if(!target){unknown("unsupported");continue;}
    if (!targetSymbol.getDeclarations().some(d => d === target.owner)) { unknown("unresolvedSymbol"); continue; }
    const dispatch=target.dispatch;
    coverage[dispatch==="direct"?"internalDirect":"memberDispatch"]++;
    coverage.resolved++;
    calls.push({ source:source.name, target:target.name, targetFile:relative(repo,targetPath).replaceAll("\\","/"),
      dispatch,line:file.getLineAndColumnAtPos(call.getStart()).line });
  }
  return { calls, coverage };
}
