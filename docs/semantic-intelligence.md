# Semantic intelligence — first implementation

C# compiler-backed source-only analysis is explicitly enabled with:

```sh
cortex analyze . --out .cortex --no-install --semantic-csharp
```

It creates a Roslyn compilation of collected C# source files with analyzer runtime platform references, resolves invocation declaration symbols, identifies private methods and overloads using documentation IDs plus source file, and distinguishes direct, interface and virtual declaration dispatch. No target MSBuild evaluation, restore, generators, or emit is requested. This is not a solution/project-faithful compilation: project references, conditional symbols, target frameworks, implicit usings and package dependencies are not reconstructed. Duplicate source identities and unrepresented declarations are not guessed. Constructor/accessor/top-level/local-function/callback sources are unsupported in this initial mode. Runtime dispatch is not established. The trusted Cortex analyzer itself may require its own .NET build or package restore if no published executable is present. Use the normal syntax mode if the opt-in source compiler is unsuitable. MSBuildWorkspace requires a separate explicit trust boundary and packaging tests.

TypeScript uses existing ts-morph compiler-selected declaration resolution plus top-level class methods, namespace/property access and class arrow-function properties where declaration identity is exact. Instance dispatch is not runtime certainty. Overloads without a body, arbitrary object methods, structural interfaces, callbacks and project-specific tsconfig paths remain incomplete. External-resolved and unsupported/unresolved categories are reported separately from graph edges.

Graph manifests expose separate C# semantic and legacy heuristic counts, TypeScript direct/member/other resolution counts, and dropped dangling edges. An internal resolved declaration is not a runtime proof. Fixture edge oracles measure precision/recall on supported cases, not enterprise-wide accuracy. Missing project context is a first-class limitation, not classified as an internal dependency failure rate.

Root and graph manifests bind to the analyzer source revision (Git checkout when available), extraction contract, package version, and selected analysis options. The pinned companion requires an exact revision; packaged non-Git installations use contract/version and do not attest native binaries. The same HEAD alone is no longer sufficient after an extractor upgrade. This is advisory local provenance, not signed build attestation.

Next: explicit trusted project/solution loading with MSBuildWorkspace and project-level failure reporting; TypeScript tsconfig/project references; interface implementation/DI edges; configuration and cross-language endpoint mapping; broader independently labeled fixture corpus; incremental analysis. No customer data used.

## Trusted workspace mode (experimental)

`cortex analyze . --out .cortex --no-install --msbuild-project path/to/project.csproj --trust-msbuild`

A separate .NET worker loads only the explicitly selected .csproj or .sln and referenced C# projects through MSBuildWorkspace. It uses actual project compilations, and SymbolFinder.FindSourceDefinitionAsync for workspace assembly targets without direct source declarations. Project assets must already be restored. The worker's own pinned NuGet dependencies may be restored by dotnet run; --no-install only disables Cortex's optional tooling installation, not NuGet behavior. Project evaluation, build logic and source generators can execute; this is not sandboxed and must only be used on trusted repositories. No model-callable auto-analysis or permission bypass is introduced. Coverage counts loaded/failed/error-bearing projects, workspace diagnostics and excluded/ambiguous files. Linked files with multiple compilation contexts are skipped, not merged. Compilation context or package changes outside the source fingerprint can still invalidate semantics; .slnx, project-specific stable IDs, runtime DI and broader benchmarks remain future work.

The workspace candidate pins Roslyn 5.0.0 and MSBuild Locator 1.11.2 to support the .NET 10 generation, rather than relying on the older syntax extractor compiler. Legacy short-name collisions never merge distinct compiler declaration IDs. The manifest records the selected repository-relative workspace entry.
