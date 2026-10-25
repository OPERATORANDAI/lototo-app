// Undirected P&ID graph: nodes are equipment, valves, blinds, junctions and terminals;
// edges are lines. Drains, vents and instruments are attachments, never nodes.
// Flow direction is deliberately ignored (back-flow, passing check valves, thermal expansion).
//
// Expects a project that passed validateProject. Inconsistencies throw instead of being
// skipped, so a programming error can never produce a silently incomplete graph.
import { NODE_COLLECTIONS, itemsOf } from './model.js';
import { compareStrings } from './order.js';

export function buildGraph(project) {
  const nodes = new Map();
  for (const [collection, kind] of Object.entries(NODE_COLLECTIONS)) {
    for (const item of itemsOf(project, collection)) {
      if (nodes.has(item.id)) throw new Error(`Duplicate node id: ${item.id}`);
      nodes.set(item.id, Object.freeze({ id: item.id, kind, item }));
    }
  }

  const lines = new Map();
  const edges = new Map([...nodes.keys()].map((id) => [id, []]));
  for (const line of itemsOf(project, 'lines')) {
    if (lines.has(line.id)) throw new Error(`Duplicate line id: ${line.id}`);
    for (const end of [line.from, line.to]) {
      if (!nodes.has(end)) throw new Error(`Line ${line.id} references unknown node ${end}`);
    }
    if (line.from === line.to) throw new Error(`Line ${line.id} connects ${line.from} to itself`);
    lines.set(line.id, line);
    const fromSide = line.fromSide ?? null;
    const toSide = line.toSide ?? null;
    edges.get(line.from).push(Object.freeze({ line: line.id, neighbour: line.to, side: fromSide, neighbourSide: toSide }));
    edges.get(line.to).push(Object.freeze({ line: line.id, neighbour: line.from, side: toSide, neighbourSide: fromSide }));
  }
  for (const list of edges.values()) {
    list.sort((a, b) => compareStrings(a.line, b.line) || compareStrings(a.neighbour, b.neighbour));
    Object.freeze(list);
  }

  return new Graph(nodes, lines, edges);
}

class Graph {
  #nodes;
  #lines;
  #edges;

  constructor(nodes, lines, edges) {
    this.#nodes = nodes;
    this.#lines = lines;
    this.#edges = edges;
  }

  hasNode(id) {
    return this.#nodes.has(id);
  }

  node(id) {
    const node = this.#nodes.get(id);
    if (!node) throw new Error(`Unknown node: ${id}`);
    return node;
  }

  line(id) {
    const line = this.#lines.get(id);
    if (!line) throw new Error(`Unknown line: ${id}`);
    return line;
  }

  // Edges of a node as [{ line, neighbour, side, neighbourSide }], sorted by line id then
  // neighbour id. side / neighbourSide name the equipment side at each end, or null.
  edges(id) {
    const list = this.#edges.get(id);
    if (!list) throw new Error(`Unknown node: ${id}`);
    return list;
  }

  degree(id) {
    return this.edges(id).length;
  }

  nodeIds() {
    return [...this.#nodes.keys()].sort(compareStrings);
  }

  lineIds() {
    return [...this.#lines.keys()].sort(compareStrings);
  }
}
