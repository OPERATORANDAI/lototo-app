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
