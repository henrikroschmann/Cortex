using System.CommandLine;
using System.Text.Json;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

var repoOption = new Option<DirectoryInfo>("--repo") { IsRequired = true };
var outOption = new Option<FileInfo>("--out") { IsRequired = true };
var semanticOption = new Option<bool>("--semantic", "Opt-in source-only Roslyn compilation (no MSBuild evaluation)");

var rootCommand = new RootCommand("Extract C# signatures");
rootCommand.AddOption(repoOption);
rootCommand.AddOption(outOption);
rootCommand.AddOption(semanticOption);

static string InvocationName(InvocationExpressionSyntax invocation)
{
    return invocation.Expression switch
    {
        IdentifierNameSyntax identifier => identifier.Identifier.Text,
        MemberAccessExpressionSyntax memberAccess => memberAccess.Name.Identifier.Text,
        GenericNameSyntax generic => generic.Identifier.Text,
        _ => invocation.Expression.ToString(),
    };
}

static int LineFor(SyntaxTree tree, SyntaxNode node)
{
    return tree.GetLineSpan(node.Span).StartLinePosition.Line + 1;
}

static IEnumerable<object> RouteAttributes(
    SyntaxTree tree,
    TypeDeclarationSyntax type,
    MethodDeclarationSyntax? method = null
)
{
    var attributes = (method == null ? type.AttributeLists : method.AttributeLists).SelectMany(
        list => list.Attributes
    );

    foreach (var attribute in attributes)
    {
        var name = attribute.Name.ToString();
        if (!name.Contains("Route") && !name.StartsWith("Http", StringComparison.OrdinalIgnoreCase))
            continue;

        var path = attribute
            .ArgumentList?.Arguments.Select(arg => arg.Expression)
            .OfType<LiteralExpressionSyntax>()
            .Select(literal => literal.Token.ValueText)
            .FirstOrDefault();

        var methodName = name.Replace("Attribute", "", StringComparison.OrdinalIgnoreCase)
            .Replace("Http", "", StringComparison.OrdinalIgnoreCase);

        yield return new
        {
            method = string.IsNullOrWhiteSpace(methodName) || methodName == "Route"
                ? "ANY"
                : methodName.ToUpperInvariant(),
            path = path ?? "",
            target = method?.Identifier.Text ?? type.Identifier.Text,
            line = LineFor(tree, attribute),
        };
    }
}

static IEnumerable<object> EventSignals(SyntaxTree tree, TypeDeclarationSyntax type, string kind)
{
    var names =
        kind == "publish"
            ? new[] { "Publish", "PublishAsync", "Emit", "Dispatch", "Send" }
            : new[] { "Subscribe", "SubscribeAsync", "Consume", "Handle" };

    foreach (var invocation in type.DescendantNodes().OfType<InvocationExpressionSyntax>())
    {
        var invocationName = InvocationName(invocation);
        if (
            !names.Any(name =>
                string.Equals(name, invocationName, StringComparison.OrdinalIgnoreCase)
            )
        )
            continue;

        var firstArgExpression = invocation.ArgumentList.Arguments.FirstOrDefault()?.Expression;
        var firstArg = firstArgExpression switch
        {
            ObjectCreationExpressionSyntax objectCreation => objectCreation.Type.ToString(),
            ImplicitObjectCreationExpressionSyntax => invocationName,
            _ => firstArgExpression?.ToString(),
        };
        var sourceMember = invocation.Ancestors().OfType<MethodDeclarationSyntax>().FirstOrDefault();
        yield return new
        {
            name = firstArg ?? invocationName,
            invocation = invocation.Expression.ToString(),
            sourceMember = sourceMember?.Identifier.Text,
            line = LineFor(tree, invocation),
        };
    }
}

static IEnumerable<object> InvocationSignals(SyntaxTree tree, TypeDeclarationSyntax type)
{
    foreach (var invocation in type.DescendantNodes().OfType<InvocationExpressionSyntax>())
    {
        var name = InvocationName(invocation);
        if (string.IsNullOrWhiteSpace(name))
            continue;

        var sourceMember = invocation.Ancestors().OfType<MethodDeclarationSyntax>().FirstOrDefault();
        yield return new
        {
            name,
            sourceMember = sourceMember?.Identifier.Text,
            line = LineFor(tree, invocation),
        };
    }
}

static IEnumerable<object> ConfigSignals(SyntaxTree tree, TypeDeclarationSyntax type)
{
    foreach (var invocation in type.DescendantNodes().OfType<InvocationExpressionSyntax>())
    {
        var invocationText = invocation.Expression.ToString();
        if (
            !invocationText.Contains("Configuration", StringComparison.OrdinalIgnoreCase)
            && !invocationText.Contains("GetValue", StringComparison.OrdinalIgnoreCase)
            && !invocationText.Contains("GetSection", StringComparison.OrdinalIgnoreCase)
        )
        {
            continue;
        }

        var key = invocation
            .ArgumentList.Arguments.Select(arg => arg.Expression)
            .OfType<LiteralExpressionSyntax>()
            .Select(literal => literal.Token.ValueText)
            .FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key))
            continue;

        yield return new
        {
            key,
            invocation = invocationText,
            line = LineFor(tree, invocation),
        };
    }
}

static IEnumerable<object> DbSetSignals(SyntaxTree tree, TypeDeclarationSyntax type)
{
    foreach (var property in type.Members.OfType<PropertyDeclarationSyntax>())
    {
        var propertyType = property.Type.ToString();
        if (!propertyType.StartsWith("DbSet<", StringComparison.OrdinalIgnoreCase))
            continue;

        yield return new
        {
            entity = propertyType.Replace("DbSet<", "").TrimEnd('>'),
            property = property.Identifier.Text,
            line = LineFor(tree, property),
        };
    }
}

rootCommand.SetHandler(
    (repo, output, semantic) =>
    {
        var files = Directory
            .GetFiles(repo.FullName, "*.cs", SearchOption.AllDirectories)
            .Where(f =>
                !f.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}")
                && !f.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}")
                && !f.EndsWith(".Designer.cs", StringComparison.OrdinalIgnoreCase)
                && !f.Contains($"{Path.DirectorySeparatorChar}Migrations{Path.DirectorySeparatorChar}")
            )
            .ToArray();

        var result = new Dictionary<string, object>();
        var trees = semantic ? files.ToDictionary(file=>file,file=>(SyntaxTree)CSharpSyntaxTree.ParseText(File.ReadAllText(file),path:file)) : null;
        var semanticAnalyzer = trees is null ? null : new SemanticCalls(repo.FullName,trees.Values.ToArray());

        var jsonOptions = new JsonSerializerOptions { WriteIndented = true };

        foreach (var file in files)
        {
            var code = File.ReadAllText(file);
            var tree = trees is null ? CSharpSyntaxTree.ParseText(code,path:file) : trees[file];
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
                    invocations = InvocationSignals(tree, t)
                        .GroupBy(item => JsonSerializer.Serialize(item))
                        .Select(group => group.First())
                        .ToArray(),
                    routes = RouteAttributes(tree, t)
                        .Concat(
                            t.Members.OfType<MethodDeclarationSyntax>()
                                .SelectMany(m => RouteAttributes(tree, t, m))
                        )
                        .ToArray(),
                    events = new
                    {
                        publishes = EventSignals(tree, t, "publish").ToArray(),
                        subscribes = EventSignals(tree, t, "subscribe").ToArray(),
                    },
                    config = new
                    {
                        configKeys = ConfigSignals(tree, t).ToArray(),
                        featureFlags = ConfigSignals(tree, t)
                            .Where(item =>
                                item.ToString()
                                    ?.Contains("Feature", StringComparison.OrdinalIgnoreCase)
                                    == true
                                || item.ToString()
                                    ?.Contains("Flag", StringComparison.OrdinalIgnoreCase) == true
                            )
                            .ToArray(),
                    },
                    dataEntities = DbSetSignals(tree, t).ToArray(),
                })
                .ToArray();

            if (types.Length > 0 || semanticAnalyzer is not null)
            {
                var relative = Path.GetRelativePath(repo.FullName, file).Replace("\\", "/");
                result[relative] = new { @namespace = namespaceName, types, semantic = semanticAnalyzer?.Analyze(tree) };
            }
        }

        var json = JsonSerializer.Serialize(result, jsonOptions);

        Directory.CreateDirectory(output.DirectoryName!);
        File.WriteAllText(output.FullName, json);
    },
    repoOption,
    outOption,
    semanticOption
);

return await rootCommand.InvokeAsync(args);
