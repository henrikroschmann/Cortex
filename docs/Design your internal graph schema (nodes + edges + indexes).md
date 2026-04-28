Good—this is the foundation everything else depends on. If you get the graph wrong, everything built on top (skills, context, impact analysis) will be brittle.

I’ll give you a **production-oriented schema**, not an academic one. It’s optimized for:

* incremental updates
* cross-language support
* fast queries (impact / flow / ownership)
* confidence-aware reasoning

---

# 🧱 1. Core Design Principles (don’t skip this)

### 1. Graph = **facts + uncertainty**

Not everything is equally true.

### 2. Separate:

* **identity** (stable)
* **structure** (AST)
* **behavior** (flows)
* **semantics** (roles)

👉 Don’t mix these into one blob.

---

### 3. Edges are first-class citizens

Most systems under-model edges. Yours should not.

---

# 🧩 2. Graph Overview

```text
Nodes:
  - Symbol
  - File
  - Module
  - Service
  - Event
  - DataEntity

Edges:
  - calls
  - imports
  - publishes
  - subscribes
  - reads
  - writes
  - owns
  - contains

Indexes:
  - by id
  - by file
  - by role
  - by relation type
```

---

# 🧱 3. Node Schema (canonical)

## Base Node

```json
{
  "id": "string",                  // globally unique
  "type": "symbol|file|event|...",
  "language": "csharp|ts|...",
  "name": "string",

  "version": "git-sha",

  "location": {
    "file": "path",
    "start": 0,
    "end": 0
  },

  "hashes": {
    "signature": "hash",
    "body": "hash"
  },

  "attributes": {},

  "semantic": {
    "role": null,
    "confidence": 0.0,
    "tags": []
  }
}
```

---

## Symbol Node (most important)

```json
{
  "id": "csharp:DeviceService.UpdateDevice",
  "type": "symbol",

  "symbolKind": "method|class|function",

  "container": "csharp:DeviceService",

  "parameters": [
    { "name": "cmd", "type": "UpdateDeviceCommand" }
  ],

  "returns": "void",

  "modifiers": ["public"],

  "semantic": {
    "role": "command-handler",
    "confidence": 0.82
  }
}
```

---

## Event Node

```json
{
  "id": "event:DeviceUpdated",
  "type": "event",

  "schema": {
    "fields": ["deviceId", "status"]
  }
}
```

---

## Service Node

```json
{
  "id": "service:DeviceService",
  "type": "service",

  "language": "csharp",
  "files": ["src/services/device/..."]
}
```

---

## File Node

```json
{
  "id": "file:src/services/device/DeviceService.cs",
  "type": "file",

  "language": "csharp",
  "symbols": [
    "csharp:DeviceService.UpdateDevice"
  ]
}
```

---

# 🔗 4. Edge Schema (this is where power comes from)

## Base Edge

```json
{
  "id": "edge:123",

  "type": "calls|publishes|subscribes|...",

  "from": "node-id",
  "to": "node-id",

  "attributes": {},

  "confidence": 1.0,

  "evidence": [
    {
      "type": "ast|naming|config",
      "source": "file:line"
    }
  ],

  "flags": {
    "async": false,
    "crossBoundary": false
  }
}
```

---

## Key Edge Types (you NEED these)

### 1. Calls

```json
{
  "type": "calls",
  "from": "BFF.UpdateDevice",
  "to": "DeviceService.UpdateDevice"
}
```

---

### 2. Publishes

```json
{
  "type": "publishes",
  "from": "DeviceService.UpdateDevice",
  "to": "event:DeviceUpdated",
  "flags": { "async": true }
}
```

---

### 3. Subscribes

```json
{
  "type": "subscribes",
  "from": "InventoryService.HandleDeviceUpdated",
  "to": "event:DeviceUpdated"
}
```

---

### 4. Contains (structure)

```json
{
  "type": "contains",
  "from": "file:DeviceService.cs",
  "to": "csharp:DeviceService.UpdateDevice"
}
```

---

### 5. Owns (semantic)

```json
{
  "type": "owns",
  "from": "service:DeviceService",
  "to": "event:DeviceUpdated"
}
```

---

### 6. Reads/Writes (optional but powerful)

```json
{
  "type": "writes",
  "from": "DeviceService.UpdateDevice",
  "to": "db:Devices"
}
```

---

# 🧠 5. Indexes (critical for performance)

## Required indexes

### 1. Node by ID

```json
{
  "csharp:DeviceService.UpdateDevice": { ... }
}
```

---

### 2. Outgoing edges

```json
{
  "from:csharp:DeviceService.UpdateDevice": [
    edge1, edge2
  ]
}
```

---

### 3. Incoming edges

```json
{
  "to:event:DeviceUpdated": [
    edgeX, edgeY
  ]
}
```

---

### 4. By type

```json
{
  "type:publishes": [edge1, edge2]
}
```

---

### 5. By role

```json
{
  "role:command-handler": [
    "csharp:DeviceService.UpdateDevice"
  ]
}
```

---

# 🔄 6. Incremental Update Model

## Store graph in shards

```text
.cortex/
  graph/
    nodes.json
    edges.json
    index/
```

---

## Update strategy

```text
changed file →
  find symbols →
    delete old nodes/edges →
      recompute →
        update indexes
```

---

## Important

Never rebuild full graph unless needed.

---

# 🧠 7. Query Primitives (build this early)

## 1. Get outgoing

```js
getOutgoing(nodeId, type?)
```

---

## 2. Get incoming

```js
getIncoming(nodeId, type?)
```

---

## 3. Traverse

```js
traverse(start, {
  depth: 3,
  edgeTypes: ["calls", "publishes"]
})
```

---

## 4. Filter by confidence

```js
edges.filter(e => e.confidence > 0.7)
```

---

# ⚠️ 8. Common mistakes (avoid these)

## ❌ 1. Mixing AST and semantic layers

Keep:

* AST = facts
* semantic = interpretation

---

## ❌ 2. Ignoring uncertainty

You WILL infer wrong things.

Model it.

---

## ❌ 3. Over-normalizing early

Don’t try to perfect schema v1.

---

## ❌ 4. Ignoring async boundaries

This is your edge—model it explicitly.

---

# 🚀 9. Minimal viable graph (build THIS first)

If you want fastest path:

### Nodes:

* Symbol
* Event

### Edges:

* calls
* publishes
* subscribes

### Indexes:

* byId
* outgoing
* incoming

---

That alone unlocks:

* impact analysis
* flow tracing
* basic context assembly

---

# 🔥 Final perspective

What you’re building here is NOT:

> a graph

It’s:

> a **reasoning substrate for agents**

If the graph is:

* stable
* queryable
* confidence-aware

👉 everything else (skills, context, MCP) becomes straightforward

