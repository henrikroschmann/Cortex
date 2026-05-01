---
name: verify-doc-links
description: Verify Cortex documentation links, stale references, missing target files, duplicate headings, and obvious Markdown consistency problems.
invokable: true
---

# Verify Cortex Documentation Links

You are working in the Cortex repository.

Your task is to verify documentation integrity across:

```txt
docs/
README.md
.continue/
````

This is a verification and repair task. It must not rewrite content broadly.

---

# Tool-use discipline

Use tools directly.

Do not repeatedly describe planned tool use.

If file inspection is required, call the file-reading, search, list, or terminal tool immediately.

Do not produce repeated statements such as:

```txt
Wait, I will use read_file...
Actually, I will use read_file...
Let me just use read_file...
```

If tool use fails, stop retrying after the allowed limit and report the blocker.

Hard limits:

* Maximum 1 sentence before a required tool call.
* Maximum 2 read attempts per file.
* Maximum 2 edit attempts per file.
* Maximum 1 terminal command retry if the error clearly identifies a safe correction.
* Never repeat the same failed tool call with the same arguments.
* Never loop on `read_file`, `edit_file`, `ls`, `grep`, `find`, `rg`, or terminal commands.
* If a file cannot be read or edited after 2 attempts, add it to **Failed files** and continue.

---

# Core rule

Do not perform broad documentation rewrites.

Only fix:

```txt
broken internal Markdown links
stale relative paths
missing anchor fragments when the intended target is obvious
duplicate top-level headings
obvious Markdown formatting defects
references to files that have been renamed
README/index links pointing to missing files
stale current-version references in current docs
```

Do not change architectural meaning unless a link or reference is clearly wrong.

Do not invent files only to satisfy links unless the repository already requires an index file and the missing file is obvious, such as:

```txt
docs/playbooks/README.md
docs/current-state/README.md
docs/architecture/README.md
```

Runtime code and actual file paths win over documentation links.

---

# Scope

Check links in:

```txt
README.md
docs/**/*.md
.continue/prompts/**/*.md
.continue/rules/**/*.md
```

If `.continue/` does not exist, skip it.

Check these link types:

```txt
relative Markdown links
absolute repository-local links
anchor links
image links
README/index links
links to docs/current-state
links to docs/architecture
links to docs/playbooks
links to docs/schema
links to docs/decisions
links to docs/changelog
links to docs/prompts
```

External web links may be listed but do not need to be verified unless tooling makes that easy.

---

# Required discovery phase

Before making changes, inspect and summarize:

```txt
documentation files scanned
repository-local Markdown links found
repository-local image links found
anchor links found
missing target files
missing target anchors
suspicious stale version references
duplicate top-level headings
README/index inconsistencies
available package version from package.json
available documentation-check commands from package.json
```

Do not edit until this discovery is complete.

---

# Link resolution rules

Resolve links relative to the file where the link appears.

Examples:

```txt
[Architecture](../architecture/system-overview.md)
[Playbooks](./playbooks/README.md)
[Runtime Boundary](current-state/runtime-boundary-v0.1.1.md)
```

For each relative link:

1. Resolve the target path from the source file directory.
2. Check whether the target file exists.
3. If the link has an anchor fragment, check whether the heading exists.
4. If the target file does not exist, search for likely renamed or moved files.
5. Fix the link only when the intended target is clear.
6. If the intended target is unclear, leave the link unchanged and report it as unresolved.

---

# Anchor rules

For Markdown heading anchors:

* Normalize headings using common GitHub-style anchor rules.
* Lowercase text.
* Replace spaces with hyphens.
* Remove most punctuation.
* Handle duplicate headings with suffixes like `-1`, `-2` where detectable.

If exact anchor verification is difficult, report uncertain anchors instead of guessing.

Do not create headings only to satisfy bad links unless the heading is clearly missing from an index document.

---

# Version reference checks

Search for stale current-version phrases such as:

```txt
current version
latest version
runtime boundary
v0.0.3
v0.0.6
0.0.3
0.0.6
```

Compare obvious current-version claims against `package.json`.

Rules:

* Do not rewrite historical changelog entries.
* Do not rewrite historical ADRs unless they falsely claim to be current.
* If a stale version reference appears in current-state docs or README, fix it when package version is clear.
* If unsure, report it.

---

# Markdown consistency checks

Check for:

```txt
duplicate top-level # headings in a single file
missing title in important index files
broken fenced code blocks
obvious malformed Markdown links
links with unescaped spaces where the file path requires encoding or path correction
index files linking to non-existing files
playbook README missing playbook files
architecture README/index missing architecture files
schema README/index missing schema files
```

Fix only obvious issues.

---

# Required repair behavior

When a broken link is found:

## If the intended target is obvious

Fix the link.

Examples:

```txt
../architecture/overview.md -> ../architecture/system-overview.md
./runtime-boundary.md -> ./runtime-boundary-v<package-version>.md
./service-pattern.md -> ./service-pattern-replication.md
```

## If multiple possible targets exist

Do not guess.

Report:

```txt
Unresolved: <source file> links to <target>, possible targets: ...
```

## If the target file is intentionally planned but not created

Do not create it unless the current documentation explicitly requires it as an index file.

Report it as:

```txt
Missing planned document.
```

## If the link points to a raw source

Keep the link if the raw source file exists.

Raw sources are provenance and should not be renamed during link verification.

---

# Commands to run if available

Use available project tooling where possible.

First inspect `package.json`.

Only run commands that exist in `package.json`.

Prefer commands such as:

```bash
npm test
npm run test
npm run lint:docs
npm run docs:check
npm run check-links
npm run markdownlint
```

If no link checker exists, perform manual repository inspection using file search and terminal commands.

Do not add a new dependency unless explicitly requested.

---

# Safe terminal commands

Prefer bounded commands such as:

```bash
find docs -name "*.md" -print
find .continue -name "*.md" -print
rg -n "\[[^\]]+\]\([^)]+\)" README.md docs .continue
rg -n "v0\.0\.3|v0\.0\.6|0\.0\.3|0\.0\.6|current version|latest version|runtime boundary" README.md docs
```

If a command fails because a path does not exist, do not retry repeatedly. Record the missing path and continue.

---

# Output expectations

For every fix, track:

```txt
source file
old link
new link
reason
```

For unresolved issues, track:

```txt
source file
broken target
reason unresolved
possible target if any
```

For failed tool actions, track:

```txt
file or command
intended action
failure reason
next safe action
```

---

# Final output required

After verification and any safe repairs, return:

```md
## Documentation link verification summary

### Files scanned
- ...

### Links checked
- Internal Markdown links:
- Image links:
- Anchor links:
- External links:

### Fixed links
| File | Old link | New link | Reason |
|---|---|---|---|

### Fixed Markdown issues
- ...

### Stale version references fixed
- ...

### Broken or unresolved links
| File | Broken target | Reason unresolved | Possible target |
|---|---|---|---|

### Suspicious anchors
| File | Anchor | Issue |
|---|---|---|

### Duplicate headings found
- ...

### Failed files or commands
| File/command | Intended action | Failure reason | Next safe action |
|---|---|---|---|

### Commands run
- ...

### All internal Markdown links resolve
Yes / No / Not verified

### Unresolved uncertainties
- ...

### Recommended follow-up issues
- ...
```

If full verification is not possible, say exactly what was checked and what was not checked.

