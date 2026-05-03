const state = {
  summary: null,
  graph: { nodes: [], edges: [] },
  positions: new Map(),
  selectedNodeId: null,
};

const els = {
  repoPath: document.querySelector("#repoPath"),
  statusPill: document.querySelector("#statusPill"),
  nodeCount: document.querySelector("#nodeCount"),
  edgeCount: document.querySelector("#edgeCount"),
  factCount: document.querySelector("#factCount"),
  entrypointCount: document.querySelector("#entrypointCount"),
  warnings: document.querySelector("#warnings"),
  searchInput: document.querySelector("#searchInput"),
  typeFilter: document.querySelector("#typeFilter"),
  roleFilter: document.querySelector("#roleFilter"),
  edgeFilter: document.querySelector("#edgeFilter"),
  refreshGraph: document.querySelector("#refreshGraph"),
  entrypointList: document.querySelector("#entrypointList"),
  graphStats: document.querySelector("#graphStats"),
  canvas: document.querySelector("#graphCanvas"),
  nodeDetails: document.querySelector("#nodeDetails"),
  traceButton: document.querySelector("#traceButton"),
  traceOutput: document.querySelector("#traceOutput"),
  factBreakdown: document.querySelector("#factBreakdown"),
  architectureSummary: document.querySelector("#architectureSummary"),
};

const ctx = els.canvas.getContext("2d");

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function optionList(select, values, label) {
  select.innerHTML = `<option value="">${label}</option>`;
  for (const value of values) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.append(option);
  }
}

async function api(path) {
  const response = await fetch(path);
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error || `Request failed: ${response.status}`);
  }
  return body;
}

function renderWarnings(summary) {
  const warnings = [
    ...(summary.lifecycle?.warnings || []),
    ...(summary.validation?.warnings || []).map(item => item.message || String(item)),
    ...(summary.validation?.errors || []).map(item => item.message || String(item)),
  ];

  if (summary.emptyState) {
    warnings.unshift(`${summary.emptyState.message} Run: ${summary.emptyState.command}`);
  }

  if (warnings.length === 0) {
    els.warnings.classList.add("hidden");
    els.warnings.innerHTML = "";
    els.statusPill.textContent = "Ready";
    els.statusPill.className = "status ok";
    return;
  }

  const warningCounts = new Map();
  for (const warning of warnings) {
    warningCounts.set(warning, (warningCounts.get(warning) || 0) + 1);
  }
  const groupedWarnings = [...warningCounts.entries()];
  const repeatedCount = warnings.length - groupedWarnings.length;
  const repeatedLabel = repeatedCount > 0 ? `, ${formatNumber(repeatedCount)} repeated` : "";

  els.warnings.classList.remove("hidden");
  els.warnings.innerHTML = `
    <details>
      <summary>
        <span>Artifact Warnings</span>
        <strong>${formatNumber(warnings.length)} total${repeatedLabel}</strong>
      </summary>
      <div class="warning-list">
        ${groupedWarnings.map(([warning, count]) => `
          <div class="warning-row">
            <span>${escapeHtml(warning)}</span>
            ${count > 1 ? `<strong>x${formatNumber(count)}</strong>` : ""}
          </div>
        `).join("")}
      </div>
    </details>
  `;
  els.statusPill.textContent = "Review";
  els.statusPill.className = "status warn";
}

function renderSummary(summary) {
  els.repoPath.textContent = summary.repoPath;
  els.nodeCount.textContent = formatNumber(summary.counts.nodes);
  els.edgeCount.textContent = formatNumber(summary.counts.edges);
  els.factCount.textContent = formatNumber(summary.counts.facts);
  els.entrypointCount.textContent = formatNumber(summary.counts.entrypoints);

  optionList(els.typeFilter, Object.keys(summary.counts.nodeTypes || {}), "All node types");
  optionList(els.roleFilter, Object.keys(summary.counts.roles || {}).filter(role => role !== "unknown"), "All roles");
  optionList(els.edgeFilter, Object.keys(summary.counts.edgeTypes || {}), "All edge types");

  els.entrypointList.innerHTML = "";
  for (const item of summary.entrypoints || []) {
    const li = document.createElement("li");
    li.textContent = `${item.file || item.name || "entrypoint"} (${item.kind || "entrypoint"})`;
    els.entrypointList.append(li);
  }
  if (!els.entrypointList.children.length) {
    const li = document.createElement("li");
    li.textContent = "No entrypoints found.";
    els.entrypointList.append(li);
  }

  renderBreakdown(summary.counts.factKinds || {});
  els.architectureSummary.innerHTML = renderMarkdown(summary.architecture || "No architecture summary artifact found.");
  renderWarnings(summary);
}

function renderBreakdown(counts) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  els.factBreakdown.innerHTML = "";

  for (const [kind, count] of entries.slice(0, 18)) {
    const row = document.createElement("div");
    row.className = "breakdown-row";
    row.innerHTML = `<span>${escapeHtml(kind)}</span><strong>${formatNumber(count)}</strong>`;
    els.factBreakdown.append(row);
  }

  if (!entries.length) {
    els.factBreakdown.textContent = "No fact artifacts found.";
  }
}

function colorFor(node) {
  if (node.type === "file") return getCss("--node-file");
  if (node.type === "symbol") return getCss("--node-symbol");
  if (node.type === "event") return getCss("--node-event");
  if (node.type === "data-entity") return getCss("--node-data");
  return getCss("--node-other");
}

function getCss(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function layoutGraph(nodes) {
  const rect = els.canvas.getBoundingClientRect();
  const width = Math.max(320, rect.width);
  const height = Math.max(360, rect.height);
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.max(120, Math.min(width, height) * 0.38);
  const positions = new Map();

  nodes.forEach((node, index) => {
    const angle = (index / Math.max(nodes.length, 1)) * Math.PI * 2;
    const ringOffset = (index % 5) * 12;
    positions.set(node.id, {
      x: centerX + Math.cos(angle) * (radius - ringOffset),
      y: centerY + Math.sin(angle) * (radius - ringOffset),
    });
  });

  return positions;
}

function resizeCanvas() {
  const rect = els.canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  els.canvas.width = Math.max(320, Math.floor(rect.width * ratio));
  els.canvas.height = Math.max(360, Math.floor(rect.height * ratio));
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function drawGraph() {
  resizeCanvas();
  const rect = els.canvas.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);

  const nodes = state.graph.nodes || [];
  const edges = state.graph.edges || [];
  state.positions = layoutGraph(nodes);

  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(10, 10, 10, 0.18)";
  for (const edge of edges) {
    const from = state.positions.get(edge.from);
    const to = state.positions.get(edge.to);
    if (!from || !to) continue;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }

  for (const node of nodes) {
    const pos = state.positions.get(node.id);
    if (!pos) continue;
    const selected = node.id === state.selectedNodeId;
    ctx.beginPath();
    ctx.fillStyle = selected ? getCss("--accent") : colorFor(node);
    ctx.strokeStyle = selected ? "#0a0a0a" : "#ffffff";
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.arc(pos.x, pos.y, selected ? 7 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.font = "700 10px Helvetica, Arial, sans-serif";
  ctx.textBaseline = "middle";
  for (const node of nodes) {
    const pos = state.positions.get(node.id);
    if (!pos) continue;
    const label = node.name || node.file || node.id;
    const displayLabel = label.slice(0, 34).toUpperCase();
    const x = pos.x + 9;
    const y = pos.y;
    const metrics = ctx.measureText(displayLabel);
    ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
    ctx.fillRect(x - 3, y - 7, metrics.width + 6, 14);
    ctx.fillStyle = node.id === state.selectedNodeId ? getCss("--accent") : "#0a0a0a";
    ctx.fillText(displayLabel, x, y);
  }
  ctx.textBaseline = "alphabetic";
}

function graphQuery() {
  const params = new URLSearchParams();
  if (els.searchInput.value.trim()) params.set("q", els.searchInput.value.trim());
  if (els.typeFilter.value) params.set("type", els.typeFilter.value);
  if (els.roleFilter.value) params.set("role", els.roleFilter.value);
  if (els.edgeFilter.value) params.set("edgeType", els.edgeFilter.value);
  params.set("limit", "500");
  return params.toString();
}

async function loadGraph() {
  const graph = await api(`/api/graph?${graphQuery()}`);
  state.graph = graph;
  els.graphStats.textContent = `${formatNumber(graph.returned.nodes)} of ${formatNumber(graph.total.nodes)} nodes, ${formatNumber(graph.returned.edges)} edges`;
  drawGraph();
}

function nearestNode(event) {
  const rect = els.canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  let nearest = null;
  let nearestDistance = Infinity;

  for (const node of state.graph.nodes || []) {
    const pos = state.positions.get(node.id);
    if (!pos) continue;
    const distance = Math.hypot(pos.x - x, pos.y - y);
    if (distance < nearestDistance) {
      nearest = node;
      nearestDistance = distance;
    }
  }

  return nearestDistance <= 14 ? nearest : null;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#039;");
}

function renderInlineMarkdown(value) {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function flushMarkdownBlock(parts, block) {
  if (block.type === "ul" && block.items.length) {
    parts.push(`<ul>${block.items.map(item => `<li>${renderInlineMarkdown(item)}</li>`).join("")}</ul>`);
  }
  if (block.type === "ol" && block.items.length) {
    parts.push(`<ol>${block.items.map(item => `<li>${renderInlineMarkdown(item)}</li>`).join("")}</ol>`);
  }
  if (block.paragraph.length) {
    parts.push(`<p>${renderInlineMarkdown(block.paragraph.join(" "))}</p>`);
  }
  block.type = null;
  block.items = [];
  block.paragraph = [];
}

function renderMarkdown(markdown) {
  const parts = [];
  const block = { type: null, items: [], paragraph: [] };
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  let inCode = false;
  let codeLines = [];

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        parts.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        codeLines = [];
        inCode = false;
      } else {
        flushMarkdownBlock(parts, block);
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flushMarkdownBlock(parts, block);
      const level = heading[1].length + 2;
      parts.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }

    const unordered = line.match(/^\s*[-*]\s+(.+)$/);
    if (unordered) {
      if (block.type !== "ul") flushMarkdownBlock(parts, block);
      block.type = "ul";
      block.items.push(unordered[1]);
      continue;
    }

    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (ordered) {
      if (block.type !== "ol") flushMarkdownBlock(parts, block);
      block.type = "ol";
      block.items.push(ordered[1]);
      continue;
    }

    if (!line.trim()) {
      flushMarkdownBlock(parts, block);
      continue;
    }

    if (block.type) flushMarkdownBlock(parts, block);
    block.paragraph.push(line.trim());
  }

  if (inCode) {
    parts.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  }
  flushMarkdownBlock(parts, block);

  return parts.join("") || "<p>No architecture summary artifact found.</p>";
}

function percent(value) {
  if (!Number.isFinite(Number(value))) return "n/a";
  return `${Math.round(Number(value) * 100)}%`;
}

function nodeLabel(nodeId) {
  return String(nodeId || "unknown").replace(/^(csharp:|file:|event:)/, "");
}

function renderBadge(label, tone = "") {
  return `<span class="trace-badge ${tone}">${escapeHtml(label)}</span>`;
}

function renderTraceItems(title, items = []) {
  if (!items.length) return "";
  return `
    <section class="trace-section">
      <h3>${escapeHtml(title)}</h3>
      <div class="trace-items">
        ${items.map(item => `
          <article class="trace-item">
            <div class="trace-item-main">
              <strong>${escapeHtml(nodeLabel(item.nodeId))}</strong>
              <span>${escapeHtml(item.nodeId || "unknown")}</span>
            </div>
            <div class="trace-item-meta">
              ${item.via ? renderBadge(item.via) : ""}
              ${item.depth ? renderBadge(`depth ${item.depth}`) : ""}
              ${renderBadge(percent(item.confidence), "confidence")}
            </div>
          </article>
        `).join("")}
      </div>
    </section>
  `;
}

function renderEvidence(edge) {
  const evidence = edge.evidence || [];
  if (!evidence.length) return "";
  return `
    <div class="trace-evidence">
      ${evidence.slice(0, 2).map(item => `
        <div>
          <span>${escapeHtml(item.extractor || item.type || "evidence")}</span>
          <strong>${escapeHtml(item.file || "unknown file")}${item.line ? `:${escapeHtml(item.line)}` : ""}</strong>
        </div>
      `).join("")}
    </div>
  `;
}

function renderTracePath(path = []) {
  if (!path.length) return "";
  return `
    <ol class="trace-path">
      ${path.map(edge => `
        <li>
          <div class="trace-edge">
            <span>${escapeHtml(nodeLabel(edge.from))}</span>
            <strong>${escapeHtml(edge.traversal || "forward")} ${escapeHtml(edge.type || "edge")}</strong>
            <span>${escapeHtml(nodeLabel(edge.to))}</span>
          </div>
          <div class="trace-edge-meta">
            ${renderBadge(percent(edge.confidence), "confidence")}
            ${edge.flags?.async ? renderBadge("async", "warn") : ""}
            ${edge.flags?.crossBoundary ? renderBadge("cross boundary", "warn") : ""}
          </div>
          ${renderEvidence(edge)}
        </li>
      `).join("")}
    </ol>
  `;
}

function renderFlows(flows = []) {
  if (!flows.length) return "";
  return `
    <section class="trace-section">
      <h3>Relationship Paths</h3>
      <div class="trace-flows">
        ${flows.slice(0, 8).map(flow => `
          <details class="trace-flow" ${flow.depth <= 2 ? "open" : ""}>
            <summary>
              <span>${escapeHtml(nodeLabel(flow.nodeId))}</span>
              <strong>${escapeHtml(flow.depth || 0)} step${flow.depth === 1 ? "" : "s"} · ${escapeHtml(percent(flow.confidence))}</strong>
            </summary>
            ${renderTracePath(flow.path || [])}
          </details>
        `).join("")}
      </div>
    </section>
  `;
}

function renderTraceWarnings(warnings = []) {
  if (!warnings.length) return "";
  const counts = new Map();
  for (const warning of warnings) counts.set(warning, (counts.get(warning) || 0) + 1);
  return `
    <details class="trace-warning-box">
      <summary>Warnings <strong>${formatNumber(warnings.length)}</strong></summary>
      ${[...counts.entries()].map(([warning, count]) => `
        <div class="trace-warning-row">
          <span>${escapeHtml(warning)}</span>
          ${count > 1 ? `<strong>x${formatNumber(count)}</strong>` : ""}
        </div>
      `).join("")}
    </details>
  `;
}

function renderTraceImpact(trace) {
  const riskTone = trace.riskLevel === "high" ? "risk-high" : trace.riskLevel === "medium" ? "risk-medium" : "";
  return `
    <div class="trace-view">
      <div class="trace-summary">
        <div>
          <span>Risk</span>
          <strong class="${riskTone}">${escapeHtml(trace.riskLevel || "unknown")}</strong>
        </div>
        <div>
          <span>Confidence</span>
          <strong>${escapeHtml(percent(trace.confidence))}</strong>
        </div>
        <div>
          <span>Direct</span>
          <strong>${formatNumber(trace.directImpact?.length || 0)}</strong>
        </div>
        <div>
          <span>Indirect</span>
          <strong>${formatNumber(trace.indirectImpact?.length || 0)}</strong>
        </div>
      </div>
      ${trace.riskReasons?.length ? `<p class="trace-risk-reasons">${trace.riskReasons.map(escapeHtml).join("; ")}</p>` : ""}
      ${renderTraceItems("Direct Impact", trace.directImpact || [])}
      ${renderTraceItems("Indirect Impact", trace.indirectImpact || [])}
      ${renderFlows(trace.flows || [])}
      ${renderTraceWarnings(trace.warnings || [])}
      <details class="trace-raw">
        <summary>Raw Trace JSON</summary>
        <pre>${escapeHtml(JSON.stringify(trace, null, 2))}</pre>
      </details>
    </div>
  `;
}

function renderNodeDetails(payload) {
  const node = payload.node;
  els.nodeDetails.innerHTML = `
    <div class="node-title">${escapeHtml(node.name || node.id)}</div>
    <div class="node-meta">
      <span>ID: ${escapeHtml(node.id)}</span>
      <span>Type: ${escapeHtml(node.type || "unknown")}</span>
      <span>Role: ${escapeHtml(node.semantic?.role || "unknown")}</span>
      <span>File: ${escapeHtml(node.file || node.location?.file || "n/a")}</span>
    </div>
    <div class="edge-list">
      <strong>Outgoing</strong>
      <ul>${payload.outgoing.slice(0, 10).map(edge => `<li>${escapeHtml(edge.type)} -> ${escapeHtml(edge.to)}</li>`).join("") || "<li>None</li>"}</ul>
    </div>
    <div class="edge-list">
      <strong>Incoming</strong>
      <ul>${payload.incoming.slice(0, 10).map(edge => `<li>${escapeHtml(edge.type)} <- ${escapeHtml(edge.from)}</li>`).join("") || "<li>None</li>"}</ul>
    </div>
  `;
}

async function selectNode(nodeId) {
  state.selectedNodeId = nodeId;
  drawGraph();
  els.traceButton.disabled = true;
  els.nodeDetails.textContent = "Loading node details...";
  const payload = await api(`/api/node/${encodeURIComponent(nodeId)}`);
  renderNodeDetails(payload);
  els.traceButton.disabled = false;
}

async function runTrace() {
  if (!state.selectedNodeId) return;
  els.traceOutput.classList.remove("empty-trace");
  els.traceOutput.textContent = "Tracing impact...";
  const trace = await api(`/api/trace?symbol=${encodeURIComponent(state.selectedNodeId)}&direction=both&maxDepth=4`);
  els.traceOutput.innerHTML = renderTraceImpact(trace);
}

function debounce(fn, delay = 180) {
  let timeout = null;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn(...args), delay);
  };
}

async function init() {
  try {
    state.summary = await api("/api/summary");
    renderSummary(state.summary);
    await loadGraph();
  } catch (err) {
    els.statusPill.textContent = "Error";
    els.statusPill.className = "status warn";
    els.warnings.classList.remove("hidden");
    els.warnings.textContent = err.message;
  }
}

els.refreshGraph.addEventListener("click", loadGraph);
els.searchInput.addEventListener("input", debounce(loadGraph));
els.typeFilter.addEventListener("change", loadGraph);
els.roleFilter.addEventListener("change", loadGraph);
els.edgeFilter.addEventListener("change", loadGraph);
els.traceButton.addEventListener("click", runTrace);
els.canvas.addEventListener("click", event => {
  const node = nearestNode(event);
  if (node) selectNode(node.id).catch(err => {
    els.nodeDetails.textContent = err.message;
  });
  if (!node) {
    state.selectedNodeId = null;
    els.traceButton.disabled = true;
    els.nodeDetails.textContent = "Select a graph node.";
    drawGraph();
  }
});
window.addEventListener("resize", debounce(drawGraph, 100));

init();
