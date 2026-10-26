import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutProject } from '../src/ui/layout.js';
import { loadExample } from './helpers/project.js';

const key = (n) => `${n.x},${n.y}`;

test('every node gets a distinct position; lines between known nodes are kept', () => {
  const layout = layoutProject(loadExample());
  assert.equal(layout.nodes.length, 14);
  assert.equal(new Set(layout.nodes.map(key)).size, 14);
  assert.equal(layout.lines.length, 13);
  for (const n of layout.nodes) {
    assert.ok(n.x >= 0 && n.x <= layout.width && n.y >= 0 && n.y <= layout.height, n.id);
  }
});

test('the main process line runs left to right along the longest chain', () => {
  const x = Object.fromEntries(layoutProject(loadExample()).nodes.map((n) => [n.id, n.x]));
  const chain = ['OPC-01', 'HV-100', 'V-101', 'HV-101', 'P-101', 'NRV-101', 'HV-102', 'E-101'];
  const xs = chain.map((id) => x[id]);
  const increasing = xs.every((v, i) => i === 0 || v > xs[i - 1]);
  const decreasing = xs.every((v, i) => i === 0 || v < xs[i - 1]);
  assert.ok(increasing || decreasing, JSON.stringify(xs));
});

test('layout is deterministic regardless of input order', () => {
  const reversed = loadExample();
  for (const value of Object.values(reversed)) if (Array.isArray(value)) value.reverse();
  const a = layoutProject(loadExample());
  const b = layoutProject(reversed);
  assert.deepEqual(a.nodes, b.nodes);
});

test('incomplete projects do not break the layout', () => {
  const p = loadExample();
  p.lines.push({ id: 'L-X', from: 'P-101', to: 'NOPE', drawing: 'PID-101' }, { id: 'L-Y', from: 'P-101', to: 'P-101', drawing: 'PID-101' });
  p.valves.push({ id: 'HV-LOOSE', tag: 'HV-LOOSE', type: 'manual', drawing: 'PID-101' });
  const layout = layoutProject(p);
  assert.equal(layout.lines.length, 13);
  assert.ok(layout.nodes.some((n) => n.id === 'HV-LOOSE'));
  assert.equal(new Set(layout.nodes.map(key)).size, layout.nodes.length);
  assert.deepEqual(layoutProject({ lines: [] }).nodes, []);
});

test('lines are drawn at right angles, from node to node', () => {
  const layout = layoutProject(loadExample());
  const at = Object.fromEntries(layout.nodes.map((n) => [n.id, n]));
  for (const l of layout.lines) {
    const points = l.points;
    assert.ok(points.length >= 2, l.id);
    for (let i = 1; i < points.length; i++) {
      const [[x1, y1], [x2, y2]] = [points[i - 1], points[i]];
      assert.ok(x1 === x2 || y1 === y2, `${l.id}: segment ${i} is not horizontal or vertical`);
    }
    // Each end is on its node: at its centre line, or a port on the side of an equipment symbol.
    const ends = [points[0], points.at(-1)];
    const nodes = [at[l.from], at[l.to]].sort((a, b) => a.x - b.x || a.y - b.y);
    for (const [i, [x, y]] of ends.entries()) {
      assert.equal(x, nodes[i].x, l.id);
      assert.ok(Math.abs(y - nodes[i].y) <= (nodes[i].kind === 'equipment' ? 10 : 0), l.id);
    }
  }
});

test('vertical runs never overlap and lines on one side of equipment leave at their own height', () => {
  const layout = layoutProject(loadExample());
  const verticals = layout.lines.flatMap((l) => l.points.slice(1).map((p, i) => [l.points[i], p, l.id]))
    .filter(([a, b]) => a[0] === b[0] && a[1] !== b[1]);
  for (const [i, [a1, b1, id1]] of verticals.entries()) {
    for (const [a2, b2, id2] of verticals.slice(i + 1)) {
      if (a1[0] !== a2[0]) continue;
      const overlap = Math.min(Math.max(a1[1], b1[1]), Math.max(a2[1], b2[1])) - Math.max(Math.min(a1[1], b1[1]), Math.min(a2[1], b2[1]));
      assert.ok(overlap <= 0, `${id1} and ${id2} overlap`);
    }
  }
  // E-101 has three lines to the right: the process outlet and both cooling water lines.
  const e101 = layout.nodes.find((n) => n.id === 'E-101');
  const exits = ['L-107', 'L-110', 'L-111'].map((id) => layout.lines.find((l) => l.id === id).points[0]);
  assert.ok(exits.every(([x]) => x === e101.x));
  assert.equal(new Set(exits.map(([, y]) => y)).size, 3);
  assert.equal(exits[0][1], e101.y, 'the line to the same row leaves straight');
});

test('routes are deterministic regardless of input order', () => {
  const reversed = loadExample();
  for (const value of Object.values(reversed)) if (Array.isArray(value)) value.reverse();
  assert.deepEqual(layoutProject(reversed).lines, layoutProject(loadExample()).lines);
});
