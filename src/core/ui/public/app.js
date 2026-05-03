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

  els.warnings.classList.remove("hidden");
  els.warnings.innerHTML = warnings.map(warning => `<div>${escapeHtml(warning)}</div>`).join("");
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
  els.architectureSummary.textContent = summary.architecture || "No architecture summary artifact found.";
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
  const width = Math.max(els.canvas.width, rect.width);
  const height = Math.max(els.canvas.height, rect.height);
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
  ctx.strokeStyle = "rgba(70, 82, 95, 0.28)";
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
    ctx.fillStyle = colorFor(node);
    ctx.strokeStyle = selected ? "#111827" : "#ffffff";
    ctx.lineWidth = selected ? 4 : 2;
    ctx.arc(pos.x, pos.y, selected ? 8 : 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = "#17202a";
  ctx.font = "12px sans-serif";
  for (const node of nodes.slice(0, 80)) {
    const pos = state.positions.get(node.id);
    if (!pos) continue;
    const label = node.name || node.file || node.id;
    ctx.fillText(label.slice(0, 28), pos.x + 10, pos.y + 4);
  }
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
  els.traceOutput.textContent = "Tracing impact...";
  const trace = await api(`/api/trace?symbol=${encodeURIComponent(state.selectedNodeId)}&direction=both&maxDepth=4`);
  els.traceOutput.textContent = JSON.stringify(trace, null, 2);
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
});
window.addEventListener("resize", debounce(drawGraph, 100));

init();
