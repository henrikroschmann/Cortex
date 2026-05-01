# Cortex Project Guide

This document serves as the primary guide for developers working on the Cortex codebase. It provides an overview of the project, its architecture, and instructions for development.

## 1. Project Overview

**Cortex** is a sophisticated system designed for advanced repository analysis, task orchestration, and capability-oriented architecture management. It enables automated exploration, impact analysis, and workflow execution within complex codebases using semantic indexing, graph structures, and capability-based security models.

### Key Technologies
- **Runtime**: Node.js (>= 18.0.0)
- **Language**: JavaScript (ESM) / TypeScript
- **Core Libraries**: 
  - `zod`: Schema validation and type safety.
  - `@modelcontextprotocol/sdk`: Support for the Model Context Protocol.
  - `ts-morph`: TypeScript AST analysis and manipulation.
  - `commander`: Command-line interface implementation.
  - `execa`: Robust child process execution.
  - `simple-git`: Git repository interaction.
  - `better-sqlite3` (Optional): High-performance local database for graph/memory storage.

## 2. Getting Started

### Prerequisites
- Node.js version 18.0.0 or higher.
- npm or yarn package manager.
- (Optional) Git installed for repository-based operations.

### Installation
1. Clone the repository.
2. Install dependencies:
   ```bash
   npm install
   ```

### Basic Usage
The primary way to interact with Cortex is via its CLI.

- **Analyze a Repository**:
  ```bash
  npm run analyze
  ```
- **Trace Impact**:
  Analyze how changes might propagate through the system.
  ```bash
  npm run trace-impact
  ```
- **CI Mode**:
  Run analysis and output results to the `.cortex` directory.
  ```bash
  npm run ci
  ```

### Running Tests
The project uses the native Node.js test runner.
```bash
npm test
```

## 3. Project Structure

### Core Directories
- `src/core/`: The heart of the system. Contains task orchestration, session management, policy engines, memory stores, and graph processing logic.
- `src/tools/`: Specialized analysis tools including AST parsers (TS/C#), semantic indexers, and relationship extractors.
- `src/skills/`: High-level automated workflows or "skills" that utilize tools and core components.
- `src/lib/`: Shared utilities and repository analysis primitives.
- `cli/`: The entry point for the command-line interface.
- `docs/`: Extensive documentation, including architecture decisions (ADRs), schemas, and playbooks.
- `test/`: Comprehensive test suite.
- `examples/`: Demonstrative implementations of task services and capabilities.

### Key Files
- `package.json`: Project metadata, dependencies, and scripts.
- `src/index.mjs`: Main entry point for the package.
- `src/repomix.config.json`: Configuration for repository packing/analysis.
- `docs/schema/`: JSON schemas for all core data structures (graph nodes, memory, proposals, etc.).

## 4. Development Workflow

### Coding Standards
- **Module System**: Uses ES Modules (ESM).
- **Type Safety**: Use `zod` for all input/output validation and schema definitions.
- **Documentation**: Significant architectural changes should be documented in `docs/decisions/` or updated in `docs/architecture/`.

### Testing Approach
- Unit tests should be written in the `test/` directory using the Node.js test runner.
- Integration tests should cover interactions between `core` components and `tools`.
- Use the `fixtures/` directory to provide consistent input for tests.

### Build and Deployment
- The project is primarily a library/CLI tool. 
- Use `npm pack --dry-run` to verify the contents of the npm package.
- The `npm run ci` command is used to simulate analysis environments.

## 5. Key Concepts

### Capability-Oriented Architecture
Cortex operates on a principle of "capabilities." Tasks and tools are granted specific capabilities (permissions) to interact with certain parts of the codebase or system, enforced by the `policy-engine`.

### Task Orchestration
The `task-orchestrator` manages complex, multi-step workflows by building task graphs, sequencing execution, and managing state transitions.

### Semantic Indexing & Graph
Cortex builds a structural and semantic representation of the codebase using graphs (nodes and edges) to represent relationships, dependencies, and code semantics.

### Memory and Session
The system maintains state across interactions through a `memory-store` and `session-management` system, allowing for long-running, context-aware workflows.

## 6. Common Tasks

### Adding a New Tool
1. Implement the tool logic in `src/tools/<tool-name>/index.js`.
2. Register the tool in `src/tools/index.js`.
3. (If applicable) Add relevant AST or semantic extraction logic.

### Defining a New Schema
1. Define the structure in a new `.schema.json` file in `docs/schema/`.
2. Create a corresponding `zod` schema in the codebase to enforce it at runtime.

## 7. Troubleshooting

- **Dependency Issues**: Ensure Node.js version meets the requirements in `package.json`. Try `npm ci` for a clean install.
- **Analysis Failures**: Check `src/core/verification.js` or relevant tool logs. Ensure the repository being analyzed is a valid Git repository if using Git-dependent features.
- **Permission Denied**: If a task fails due to lack of capabilities, check the capability tokens and policy definitions in `src/core/policy-engine.js`.

## 8. References
- [Project README](README.md)
- [Architecture Docs](docs/architecture/README.md)
- [Detailed Schemas](docs/schema/)
- [Playbooks for advanced workflows](docs/playbooks/README.md)

---
*Note: This guide is automatically generated and may require verification for certain sections as the codebase evolves.*
```