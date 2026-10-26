// Deterministic automatic layout for the topology diagram (no DOM, testable in Node).
// Layers come from a breadth-first search starting at one end of the longest chain of each
// connected part, so the main process line runs left to right. Tolerant of incomplete
// projects: lines whose ends are not nodes are skipped (validation reports them).
// Lines are drawn at right angles (ISA-5.1 convention): horizontal out of a node, vertical in
// the gap between two layers, horizontal into the next node. Labels sit above or below a node,
// so they never lie on a line.
import { NODE_COLLECTIONS, itemsOf } from '../core/model.js';
import { compareStrings } from '../core/order.js';

// Room for separate connections on the side of an equipment symbol, and between vertical runs.
const PORT_SPREAD = 10;
const LANE_SPACING = 10;

export function layoutProject(project, { dx = 115, dy = 90, margin = 60 } = {}) {
  const kinds = new Map();
  for (const [collection, kind] of Object.entries(NODE_COLLECTIONS)) {
    for (const item of itemsOf(project, collection)) if (!kinds.has(item.id)) kinds.set(item.id, kind);
  }
  const ids = [...kinds.keys()].sort(compareStrings);
  const lines = itemsOf(project, 'lines')
    .filter((l) => kinds.has(l.from) && kinds.has(l.to) && l.from !== l.to)
    .sort((a, b) => compareStrings(a.id, b.id));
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
    lines: routeLines(lines, positions, kinds, dx),
    width: margin * 2 + maxLayer * dx,
    height: margin * 2 + Math.max(rowOffset - 1, 0) * dy,
  };
}

// Orthogonal route per line as a list of [x, y] points. In a breadth-first layering a line joins
// two neighbouring layers or two nodes of the same layer; the vertical run lies in the gap to the
// right of the left node, each in its own lane so runs never overlap. Several lines on one side of
// an equipment symbol leave it at their own height, so they do not look like a tee.
function routeLines(lines, positions, kinds, dx) {
  const ends = lines.map((l) => {
    const [a, b] = [l.from, l.to].sort((p, q) => positions.get(p).x - positions.get(q).x || positions.get(p).y - positions.get(q).y || compareStrings(p, q));
    return { line: l, left: a, right: b, sameLayer: positions.get(a).x === positions.get(b).x };
  });

  // Port offsets: per node and side, lines to lower rows leave lower, the farthest lowest.
  const offset = new Map();
  const sides = new Map();
  const addSide = (node, side, other, key) => {
    const k = `${node}|${side}`;
    if (!sides.has(k)) sides.set(k, []);
    sides.get(k).push({ other, key });
  };
  for (const e of ends) {
    addSide(e.left, 'right', e.right, `${e.line.id}|${e.left}`);
    addSide(e.right, e.sameLayer ? 'right' : 'left', e.left, `${e.line.id}|${e.right}`);
  }
  for (const [k, list] of sides) {
    const node = k.split('|')[0];
    if (kinds.get(node) !== 'equipment' || list.length < 2) continue;
    const y = positions.get(node).y;
    const below = list.filter((s) => positions.get(s.other).y > y).sort((p, q) => positions.get(p.other).y - positions.get(q.other).y || compareStrings(p.key, q.key));
    const above = list.filter((s) => positions.get(s.other).y < y).sort((p, q) => positions.get(q.other).y - positions.get(p.other).y || compareStrings(p.key, q.key));
    const step = PORT_SPREAD / Math.max(below.length, above.length, 1);
    below.forEach((s, i) => offset.set(s.key, step * (i + 1)));
    above.forEach((s, i) => offset.set(s.key, -step * (i + 1)));
  }
  const port = (e, node) => {
    const p = positions.get(node);
    return [p.x, p.y + (offset.get(`${e.line.id}|${node}`) ?? 0)];
  };

  // Lanes per gap: the longest vertical run lies farthest left, so fanning out does not cross.
  const routes = new Map();
  const gaps = new Map();
  for (const e of ends) {
    const a = port(e, e.left);
    const b = port(e, e.right);
    if (a[1] === b[1] && !e.sameLayer) {
      routes.set(e.line.id, [a, b]);
      continue;
    }
    const gap = positions.get(e.left).x;
    if (!gaps.has(gap)) gaps.set(gap, []);
    gaps.get(gap).push({ e, a, b });
  }
  for (const [gap, runs] of gaps) {
    runs.sort((p, q) => Math.abs(q.b[1] - q.a[1]) - Math.abs(p.b[1] - p.a[1]) || compareStrings(p.e.line.id, q.e.line.id));
    const spacing = runs.length > 1 ? Math.min(LANE_SPACING, (dx * 0.4) / (runs.length - 1)) : 0;
    runs.forEach(({ e, a, b }, i) => {
      const x = gap + dx / 2 + (i - (runs.length - 1) / 2) * spacing;
      routes.set(e.line.id, [a, [x, a[1]], [x, b[1]], b]);
    });
  }
  return lines.map((l) => ({ id: l.id, from: l.from, to: l.to, points: routes.get(l.id) }));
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
