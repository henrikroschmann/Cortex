using System.CommandLine;
using System.Text.Json;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

var repoOption = new Option<DirectoryInfo>("--repo") { IsRequired = true };
var outOption = new Option<FileInfo>("--out") { IsRequired = true };

var rootCommand = new RootCommand("Extract C# signatures");
rootCommand.AddOption(repoOption);
rootCommand.AddOption(outOption);

static string InvocationName(InvocationExpressionSyntax invocation)
{
    return invocation.Expression switch
    {
        IdentifierNameSyntax identifier => identifier.Identifier.Text,
        MemberAccessExpressionSyntax memberAccess => memberAccess.Name.Identifier.Text,
        GenericNameSyntax generic => generic.Identifier.Text,
        _ => invocation.Expression.ToString()
    };
}

rootCommand.SetHandler((repo, output) =>
    {
        var files = Directory
            .GetFiles(repo.FullName, "*.cs", SearchOption.AllDirectories)
            .Where(f =>
                !f.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}")
                && !f.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}")
            )
            .ToArray();

        var result = new Dictionary<string, object>();

        var jsonOptions = new JsonSerializerOptions { WriteIndented = true };

        foreach (var file in files)
        {
            var code = File.ReadAllText(file);
            var tree = CSharpSyntaxTree.ParseText(code);
            var root = tree.GetRoot();

            var namespaceName = root.DescendantNodes()
                .OfType<BaseNamespaceDeclarationSyntax>()
                .FirstOrDefault()
                ?.Name.ToString();

            var types = root.DescendantNodes()
                .OfType<TypeDeclarationSyntax>()
                .Select(t => new
                {
                    name = t.Identifier.Text,
                    kind = t.Kind().ToString().Replace("Declaration", "").ToLowerInvariant(),
                    members = t
                        .Members.OfType<MethodDeclarationSyntax>()
                        .Where(m => m.Modifiers.Any(x => x.Text == "public"))
                        .Select(m =>
                            $"{m.ReturnType} {m.Identifier.Text}({string.Join(", ", m.ParameterList.Parameters.Select(p => $"{p.Type} {p.Identifier.Text}"))})"
                        )
                        .ToArray(),
                    constructors = t
                        .Members.OfType<ConstructorDeclarationSyntax>()
                        .Select(c =>
                            $"{c.Identifier.Text}({string.Join(", ", c.ParameterList.Parameters.Select(p => $"{p.Type} {p.Identifier.Text}"))})"
                        )
                        .ToArray(),
                    invocations = t
                        .DescendantNodes()
                        .OfType<InvocationExpressionSyntax>()
                        .Select(InvocationName)
                        .Where(name => !string.IsNullOrWhiteSpace(name))
                        .Distinct()
                        .OrderBy(name => name)
                        .ToArray(),
                })
                .ToArray();

            if (types.Length > 0)
            {
                var relative = Path.GetRelativePath(repo.FullName, file).Replace("\\", "/");
                result[relative] = new { @namespace = namespaceName, types };
            }
        }

        var json = JsonSerializer.Serialize(result, jsonOptions);

        Directory.CreateDirectory(output.DirectoryName!);
        File.WriteAllText(output.FullName, json);
    },
    repoOption,
    outOption
);

return await rootCommand.InvokeAsync(args);
