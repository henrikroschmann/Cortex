# CI and release workflow

Package CI runs the full test suite on Ubuntu 24.04, Node 24 and .NET 10, validates the package contents and uploads a tarball. Action runtimes use Node 24-compatible major versions. Pull requests and branch pushes do not publish anything.

The release workflow can also be exercised as a dry run on a workflow-changing pull request or by manual dispatch. Release builds use explicit x64 runner labels for Linux, Windows and Intel macOS, stage archives from the npm package file list, install production dependencies, smoke-check the staged CLI and upload distinct artifacts. A separate job builds a single npm tarball containing the three x64 native analyzers.

Only a push of a matching `v<package.json version>` tag can publish. Tests and every build must succeed first. The npm job publishes the already-built tarball; a single final job creates the GitHub release with all three archives. No release write permission is granted to build or PR jobs. Release publication across the package registry and GitHub Releases is not atomic; if publication partly succeeds, inspect registry and release state before retrying. ARM64 release artifacts are not added by this change.

No version bump or release tag is included in this CI migration.
