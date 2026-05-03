/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Node {
  id: string;
  name?: string;
  type: 'file' | 'symbol' | 'event' | 'data-entity' | string;
  file?: string;
  semantic?: {
    role: string;
  };
  location?: {
    file: string;
  };
}

export interface Edge {
  from: string;
  to: string;
  type: string;
}

export interface GraphData {
  nodes: Node[];
  edges: Edge[];
  total: { nodes: number; edges: number };
  returned: { nodes: number; edges: number };
}

export interface Summary {
  repoPath: string;
  counts: {
    nodes: number;
    edges: number;
    facts: number;
    entrypoints: number;
    nodeTypes: Record<string, number>;
    roles: Record<string, number>;
    edgeTypes: Record<string, number>;
    factKinds: Record<string, number>;
  };
  entrypoints: { name?: string; file?: string; kind?: string }[];
  architecture?: string;
  lifecycle?: { warnings: string[] };
  validation?: { warnings: { message: string }[]; errors: { message: string }[] };
  emptyState?: { message: string; command: string };
}
