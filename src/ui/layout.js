// Deterministic automatic layout for the topology diagram (no DOM, testable in Node).
// Layers come from a breadth-first search starting at one end of the longest chain of each
// connected part, so the main process line runs left to right. Tolerant of incomplete
// projects: lines whose ends are not nodes are skipped (validation reports them).
import { NODE_COLLECTIONS, itemsOf } from '../core/model.js';
import { compareStrings } from '../core/order.js';

export function layoutProject(project, { dx = 115, dy = 90, margin = 60 } = {}) {
  const kinds = new Map();
  for (const [collection, kind] of Object.entries(NODE_COLLECTIONS)) {
    for (const item of itemsOf(project, collection)) if (!kinds.has(item.id)) kinds.set(item.id, kind);
  }
  const ids = [...kinds.keys()].sort(compareStrings);
  const lines = itemsOf(project, 'lines').filter((l) => kinds.has(l.from) && kinds.has(l.to) && l.from !== l.to);
  const adjacency = new Map(ids.map((id) => [id, new Set()]));
  for (const l of lines) {
    adjacency.get(l.from).add(l.to);
    adjacency.get(l.to).add(l.from);
  }
  const neighbours = (id) => [...adjacency.get(id)].sort(compareStrings);

  const positions = new Map();
  const placed = new Set();
  let rowOffset = 0;
  let maxLayer = 0;
  for (const start of ids) {
    if (placed.has(start)) continue;
    const component = bfs(start, neighbours).order;
    component.forEach((id) => placed.add(id));
    const root = farthest(start, neighbours);
    const { layerOf } = bfs(root, neighbours);

    const layers = [];
    for (const id of component) (layers[layerOf.get(id)] ??= []).push(id);
    const rowOf = new Map();
    layers.forEach((layer, l) => {
      // Order by the mean row of neighbours in the previous layer, then by id.
      const score = (id) => {
        const prev = neighbours(id).filter((n) => layerOf.get(n) === l - 1).map((n) => rowOf.get(n));
        return prev.length > 0 ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
      };
      layer.sort((a, b) => score(a) - score(b) || compareStrings(a, b));
      layer.forEach((id, row) => {
        rowOf.set(id, row);
        positions.set(id, { x: margin + l * dx, y: margin + (rowOffset + row) * dy });
      });
    });
    maxLayer = Math.max(maxLayer, layers.length - 1);
    rowOffset += Math.max(...layers.map((layer) => layer.length)) + 1;
  }

  return {
    nodes: ids.map((id) => ({ id, kind: kinds.get(id), ...positions.get(id) })),
    lines: lines.map((l) => ({ id: l.id, from: l.from, to: l.to })),
    width: margin * 2 + maxLayer * dx,
    height: margin * 2 + Math.max(rowOffset - 1, 0) * dy,
  };
}

function bfs(root, neighbours) {
  const layerOf = new Map([[root, 0]]);
  const order = [root];
  for (let i = 0; i < order.length; i++) {
    for (const n of neighbours(order[i])) {
      if (!layerOf.has(n)) {
        layerOf.set(n, layerOf.get(order[i]) + 1);
        order.push(n);
      }
    }
  }
  return { layerOf, order };
}

// Farthest node from start (smallest id on ties): one end of a longest shortest path.
function farthest(start, neighbours) {
  const { layerOf } = bfs(start, neighbours);
  let best = start;
  for (const [id, layer] of layerOf) {
    const bestLayer = layerOf.get(best);
    if (layer > bestLayer || (layer === bestLayer && compareStrings(id, best) < 0)) best = id;
  }
  return best;
}
