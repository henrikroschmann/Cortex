using Microsoft.Build.Locator;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.FindSymbols;
using Microsoft.CodeAnalysis.MSBuild;
using System.Text.Json;

if(args.Length!=6||args[0]!="--repo"||args[2]!="--project"||args[4]!="--out")
    throw new ArgumentException("Expected --repo ROOT --project PROJECT --out FILE");
var root=Path.GetFullPath(args[1]);
var entry=Path.GetFullPath(args[3]);
var output=Path.GetFullPath(args[5]);
MSBuildLocator.RegisterDefaults();
await Analyze(root,entry,output);

static bool InRepo(string root,string path)
{
    if(string.IsNullOrEmpty(path)||!Path.IsPathFullyQualified(path))return false;
    var rel=Path.GetRelativePath(root,path);
    if(Path.IsPathRooted(rel)||rel==".."||rel.StartsWith(".."+Path.DirectorySeparatorChar,StringComparison.Ordinal))return false;
    return !rel.Split(Path.DirectorySeparatorChar).Any(p=>p is "bin" or "obj" or ".git" or ".cortex" or "node_modules");
}

static async Task Analyze(string root,string entry,string output)
{
    if(!InRepo(root,entry)||!File.Exists(entry))throw new ArgumentException("Entry project must be inside repository");
    using var workspace=MSBuildWorkspace.Create();
    int workspaceWarnings=0,workspaceFailures=0;
    workspace.WorkspaceFailed+=(_,e)=>{
        if(e.Diagnostic.Kind==WorkspaceDiagnosticKind.Failure)Interlocked.Increment(ref workspaceFailures);
        else Interlocked.Increment(ref workspaceWarnings);
    };
    workspace.LoadMetadataForReferencedProjects=false;
    if(entry.EndsWith(".sln",StringComparison.OrdinalIgnoreCase))await workspace.OpenSolutionAsync(entry);
    else if(entry.EndsWith(".csproj",StringComparison.OrdinalIgnoreCase))await workspace.OpenProjectAsync(entry);
    else throw new ArgumentException("Only explicit .sln and .csproj entries are supported");
    var solution=workspace.CurrentSolution;
    var inputs=new List<(Compilation Compilation,SyntaxTree Tree)>();
    var assemblies=new HashSet<string>(StringComparer.Ordinal);
    int projectsLoaded=0,projectsFailed=0,projectsWithErrors=0,excludedFiles=0;
    foreach(var project in solution.Projects.Where(p=>p.Language==LanguageNames.CSharp))
    {
        try
        {
            var compilation=await project.GetCompilationAsync();
            if(compilation is null){projectsFailed++;continue;}
            if(compilation.GetDiagnostics().Any(d=>d.Severity==DiagnosticSeverity.Error))projectsWithErrors++;
            projectsLoaded++;
            assemblies.Add(compilation.AssemblyName??"");
            // Only ordinary repository source documents. Generated/external
            // declarations can participate in binding but are not emitted.
            foreach(var document in project.Documents)
            {
                var tree=await document.GetSyntaxTreeAsync();
                if(tree is null||!InRepo(root,tree.FilePath)||!compilation.ContainsSyntaxTree(tree)){excludedFiles++;continue;}
                inputs.Add((compilation,tree));
            }
        }
        catch{projectsFailed++;}
    }
    if(projectsLoaded==0)throw new InvalidOperationException("No C# project compilation could be loaded");
    var comparer=OperatingSystem.IsWindows()?StringComparer.OrdinalIgnoreCase:StringComparer.Ordinal;
    var groups=inputs.GroupBy(x=>Path.GetFullPath(x.Tree.FilePath),comparer).ToArray();
    int ambiguousFiles=groups.Count(g=>g.Count()!=1);
    var unique=groups.Where(g=>g.Count()==1).Select(g=>g.Single()).ToArray();
    if(unique.Length==0)throw new InvalidOperationException("No unambiguous repository source documents");
    bool Internal(IMethodSymbol symbol)=>assemblies.Contains(symbol.ContainingAssembly?.Name??"");
    // FindSourceDefinition uses the loaded solution, never a name-only match.
    var cache=new Dictionary<ISymbol,IMethodSymbol?>(SymbolEqualityComparer.Default);
    IMethodSymbol? Resolve(IMethodSymbol symbol)
    {
        if(cache.TryGetValue(symbol,out var previous))return previous;
        var found=SymbolFinder.FindSourceDefinitionAsync(symbol,solution).GetAwaiter().GetResult() as IMethodSymbol;
        cache[symbol]=found;return found;
    }
    var analyzer=new SemanticCalls(root,unique,"msbuild-workspace-v1",Resolve,Internal);
    var files=unique.ToDictionary(x=>Path.GetRelativePath(root,x.Tree.FilePath).Replace('\\','/'),x=>analyzer.Analyze(x.Tree),StringComparer.Ordinal);
    var report=new {mode="msbuild-workspace-v1",files,coverage=new {projectsLoaded,projectsFailed,projectsWithErrors,
        workspaceWarnings,workspaceFailures,ambiguousFiles,excludedFiles,sourceFiles=files.Count}};
    Directory.CreateDirectory(Path.GetDirectoryName(output)!);
    File.WriteAllText(output,JsonSerializer.Serialize(report,new JsonSerializerOptions{WriteIndented=true}));
}
