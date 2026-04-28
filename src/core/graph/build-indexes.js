function compareIds(a, b) {
  return String(a).localeCompare(String(b));
}

function fileForNode(node) {
  return node.file || node.location?.file || null;
}

function roleForNode(node) {
  return node.semantic?.role || null;
}

function sortedObjectEntries(object) {
  return Object.fromEntries(
    Object.entries(object)
      .sort(([a], [b]) => compareIds(a, b))
      .map(([key, value]) => [
        key,
        Array.isArray(value) ? [...value].sort(compareIds) : value,
      ])
  );
}

export function buildIndexes(nodes = [], edges = [], options = {}) {
  const sortedNodes = [...nodes].sort((a, b) => compareIds(a.id, b.id));
  const sortedEdges = [...edges].sort((a, b) => compareIds(a.id, b.id));

  const nodesById = {};
  const outgoingByNode = {};
  const incomingByNode = {};
  const edgesByType = {};
  const nodesByFile = {};
  const nodesByRole = {};

  for (const node of sortedNodes) {
    nodesById[node.id] = node;

    const file = fileForNode(node);
    if (file) {
      nodesByFile[file] ??= [];
      nodesByFile[file].push(node.id);
    }

    const role = roleForNode(node);
    if (role) {
      nodesByRole[role] ??= [];
      nodesByRole[role].push(node.id);
    }
  }

  for (const edge of sortedEdges) {
    outgoingByNode[edge.from] ??= [];
    outgoingByNode[edge.from].push(edge);

    incomingByNode[edge.to] ??= [];
    incomingByNode[edge.to].push(edge);

    edgesByType[edge.type] ??= [];
    edgesByType[edge.type].push(edge);
  }

  for (const bucket of [outgoingByNode, incomingByNode, edgesByType]) {
    for (const key of Object.keys(bucket)) {
      bucket[key] = bucket[key].sort((a, b) => compareIds(a.id, b.id));
    }
  }

  return {
    nodesById,
    outgoingByNode: Object.fromEntries(Object.entries(outgoingByNode).sort(([a], [b]) => compareIds(a, b))),
    incomingByNode: Object.fromEntries(Object.entries(incomingByNode).sort(([a], [b]) => compareIds(a, b))),
    edgesByType: Object.fromEntries(Object.entries(edgesByType).sort(([a], [b]) => compareIds(a, b))),
    nodesByFile: sortedObjectEntries(nodesByFile),
    nodesByRole: sortedObjectEntries(nodesByRole),
    dirtyNodes: [...(options.dirtyNodes || [])].sort(compareIds),
  };
}

