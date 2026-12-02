using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

// Source-only compilation. No MSBuild project evaluation, restore, generators,
// target execution, or emit. Project-specific references/options are unavailable.
internal sealed class SemanticCalls
{
    private readonly string root;
    private readonly Dictionary<SyntaxTree,SemanticModel> models = new();
    private readonly string mode;
    private readonly Func<IMethodSymbol,IMethodSymbol?>? sourceDefinition;
    private readonly Func<IMethodSymbol,bool>? isWorkspaceSymbol;
    private readonly Dictionary<(string Path,int Start),Declaration> declarations = new();
    private readonly Dictionary<string,List<Declaration>> byFile = new(StringComparer.Ordinal);

    internal sealed record Declaration(string id,string name,string typeName,string namespaceName,string signature,string file,int line);
    internal sealed record Call(string source,string target,string targetFile,int line,string dispatch);
    internal sealed class Counts
    {
        public int total { get; set; }
        public int internalResolved { get; set; }
        public int interfaceDispatch { get; set; }
        public int virtualDispatch { get; set; }
        public int externalResolved { get; set; }
        public int dynamic { get; set; }
        public int unsupported { get; set; }
        public int unresolved { get; set; }
    }

    private string Relative(string path) => Path.GetRelativePath(root,path).Replace('\\','/');
    private static int Line(SyntaxNode node) => node.SyntaxTree.GetLineSpan(node.Span).StartLinePosition.Line+1;

    private static IReadOnlyList<(Compilation Compilation,SyntaxTree Tree)> SourceModels(IReadOnlyList<SyntaxTree> trees)
    {
        var paths=((string?)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")??"")
            .Split(Path.PathSeparator,StringSplitOptions.RemoveEmptyEntries).Distinct();
        var references=paths.Select(path=>MetadataReference.CreateFromFile(path)).ToArray();
        var compilation=CSharpCompilation.Create("Cortex.SourceAnalysis",trees,references,
            new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary,allowUnsafe:true));
        return trees.Select(tree=>((Compilation)compilation,tree)).ToArray();
    }

    public SemanticCalls(string root,IReadOnlyList<SyntaxTree> trees):this(root,SourceModels(trees),"source-only-v1"){}

    public SemanticCalls(string root,IReadOnlyList<(Compilation Compilation,SyntaxTree Tree)> inputs,string mode,
        Func<IMethodSymbol,IMethodSymbol?>? sourceDefinition=null,Func<IMethodSymbol,bool>? isWorkspaceSymbol=null)
    {
        this.root=root;this.mode=mode;this.sourceDefinition=sourceDefinition;this.isWorkspaceSymbol=isWorkspaceSymbol;
        foreach(var (compilation,tree) in inputs)
        {
            var model=compilation.GetSemanticModel(tree);models[tree]=model;
            var file=Relative(tree.FilePath);
            var list=new List<Declaration>();
            foreach(var method in tree.GetRoot().DescendantNodes().OfType<MethodDeclarationSyntax>())
            {
                if(model.GetDeclaredSymbol(method) is not IMethodSymbol symbol)continue;
                var docId=symbol.GetDocumentationCommentId();
                if(string.IsNullOrEmpty(docId))continue;
                var signature=$"{method.ReturnType} {method.Identifier.Text}({string.Join(", ",method.ParameterList.Parameters.Select(p=>$"{p.Type} {p.Identifier.Text}"))})";
                var item=new Declaration("csharp-semantic:"+file+":"+docId,symbol.Name,
                    symbol.ContainingType.Name,symbol.ContainingNamespace.IsGlobalNamespace?"":symbol.ContainingNamespace.ToDisplayString(),signature,file,Line(method));
                list.Add(item);declarations[(tree.FilePath,method.SpanStart)]=item;
            }
            byFile[file]=list;
        }
        // Identical documentation IDs within a file are ambiguous (e.g. broken
        // source). Never merge their declarations into one alleged target.
        var duplicates=declarations.Values.GroupBy(d=>d.id).Where(g=>g.Count()>1).Select(g=>g.Key).ToHashSet();
        foreach(var key in declarations.Where(p=>duplicates.Contains(p.Value.id)).Select(p=>p.Key).ToArray())declarations.Remove(key);
        foreach(var list in byFile.Values)list.RemoveAll(d=>duplicates.Contains(d.id));
    }

    private Declaration? Find(IMethodSymbol symbol)
    {
        var definition=(symbol.ReducedFrom??symbol).OriginalDefinition;
        if(definition.DeclaringSyntaxReferences.Length==0 && isWorkspaceSymbol?.Invoke(definition)==true)
            definition=sourceDefinition?.Invoke(definition)??definition;
        var matches=definition.DeclaringSyntaxReferences.Select(r=>r.GetSyntax())
            .Select(n=>declarations.GetValueOrDefault((n.SyntaxTree.FilePath,n.SpanStart)))
            .Where(d=>d is not null).Distinct().ToArray();
        return matches.Length==1?matches[0]:null;
    }

    public object Analyze(SyntaxTree tree)
    {
        var model=models[tree];
        var counts=new Counts();
        var calls=new List<Call>();
        foreach(var invocation in tree.GetRoot().DescendantNodes().OfType<InvocationExpressionSyntax>())
        {
            counts.total++;
            // Do not attribute deferred callbacks/local functions to their
            // enclosing method as though they ran synchronously.
            var owner=invocation.Ancestors().FirstOrDefault(n=>n is MethodDeclarationSyntax
                or AnonymousFunctionExpressionSyntax or LocalFunctionStatementSyntax or ConstructorDeclarationSyntax
                or AccessorDeclarationSyntax);
            if(owner is not MethodDeclarationSyntax method||
                !declarations.TryGetValue((tree.FilePath,method.SpanStart),out var source))
            {counts.unsupported++;continue;}
            if(model.GetSymbolInfo(invocation).Symbol is not IMethodSymbol symbol)
            {
                var receiver=invocation.Expression is MemberAccessExpressionSyntax access?access.Expression:invocation.Expression;
                if(model.GetTypeInfo(receiver).Type?.TypeKind==TypeKind.Dynamic)counts.dynamic++;
                else counts.unresolved++;
                continue;
            }
            if(symbol.MethodKind==MethodKind.DelegateInvoke){counts.dynamic++;continue;}
            var target=Find(symbol);
            if(target is null)
            {
                if(symbol.Locations.Any(l=>l.IsInSource)||isWorkspaceSymbol?.Invoke(symbol)==true)counts.unsupported++;
                else counts.externalResolved++;
                continue;
            }
            var dispatch=symbol.ContainingType.TypeKind==TypeKind.Interface?"interface":
                (symbol.IsVirtual||symbol.IsAbstract||symbol.IsOverride)&&!symbol.IsSealed?"virtual":"direct";
            if(dispatch=="interface")counts.interfaceDispatch++;
            else if(dispatch=="virtual")counts.virtualDispatch++;
            else counts.internalResolved++;
            calls.Add(new Call(source.id,target.id,target.file,Line(invocation),dispatch));
        }
        return new {mode,declarations=byFile[Relative(tree.FilePath)],calls,coverage=counts};
    }
}
