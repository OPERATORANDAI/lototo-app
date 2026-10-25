import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph } from '../src/core/graph.js';
import { loadExample } from './helpers/project.js';

const edgesOf = (graph, id) => graph.edges(id).map((e) => `${e.line}->${e.neighbour}`);

test('sample unit: nodes are equipment, valves and terminals; attachments are not nodes', () => {
  const graph = buildGraph(loadExample());
  assert.equal(graph.nodeIds().length, 3 + 7 + 4);
  assert.equal(graph.lineIds().length, 13);
  for (const id of ['DR-101', 'VT-103', 'PI-101', 'ES-101', 'PID-101']) assert.equal(graph.hasNode(id), false, id);
  assert.equal(graph.node('P-101').kind, 'equipment');
  assert.equal(graph.node('NRV-101').kind, 'valve');
  assert.equal(graph.node('OPC-01').kind, 'terminal');
});

test('edges are undirected', () => {
  const graph = buildGraph(loadExample());
  assert.deepEqual(edgesOf(graph, 'P-101'), ['L-103->HV-101', 'L-104->NRV-101']);
  assert.deepEqual(edgesOf(graph, 'NRV-101'), ['L-104->P-101', 'L-105->HV-102']);
  assert.deepEqual(edgesOf(graph, 'OPC-01'), ['L-100->HV-100']);
});

test('degrees in the sample unit', () => {
  const graph = buildGraph(loadExample());
  const expected = {
    'V-101': 2, 'P-101': 2, 'E-101': 4,
    'HV-100': 2, 'HV-101': 2, 'NRV-101': 2, 'HV-102': 2, 'HV-103': 2, 'HV-104': 2, 'HV-105': 2,
    'OPC-01': 1, 'OPC-02': 1, 'BL-CWS': 1, 'BL-CWR': 1,
  };
  for (const [id, degree] of Object.entries(expected)) assert.equal(graph.degree(id), degree, id);
});

test('edges are sorted by line id, independent of input order', () => {
  const project = loadExample();
  for (const value of Object.values(project)) if (Array.isArray(value)) value.reverse();
  const graph = buildGraph(project);
  assert.deepEqual(edgesOf(graph, 'E-101'), ['L-106->HV-102', 'L-107->HV-103', 'L-110->HV-104', 'L-111->HV-105']);
  assert.deepEqual(graph.nodeIds(), buildGraph(loadExample()).nodeIds());
});

test('parallel lines between the same two nodes are both kept', () => {
  const project = loadExample();
  project.lines.push({ id: 'L-199', from: 'HV-101', to: 'P-101', drawing: 'PID-101' });
  const graph = buildGraph(project);
  assert.deepEqual(edgesOf(graph, 'P-101'), ['L-103->HV-101', 'L-104->NRV-101', 'L-199->HV-101']);
  assert.equal(graph.degree('HV-101'), 3);
});

test('optional collections may be absent', () => {
  const project = loadExample();
  delete project.blinds;
  delete project.junctions;
  assert.equal(buildGraph(project).nodeIds().length, 14);
});

test('graph returned edges cannot be mutated', () => {
  const graph = buildGraph(loadExample());
  assert.throws(() => graph.edges('P-101').push({}), TypeError);
  assert.throws(() => { graph.node('P-101').kind = 'valve'; }, TypeError);
});

test('inconsistent input throws instead of being skipped', () => {
  const withLine = (from, to) => {
    const p = loadExample();
    p.lines.push({ id: 'L-199', from, to, drawing: 'PID-101' });
    return p;
  };
  assert.throws(() => buildGraph(withLine('P-101', 'HV-999')), /unknown node HV-999/);
  assert.throws(() => buildGraph(withLine('DR-101', 'P-101')), /unknown node DR-101/);
  assert.throws(() => buildGraph(withLine('P-101', 'P-101')), /to itself/);

  const duplicateNode = loadExample();
  duplicateNode.valves.push({ id: 'P-101', tag: 'X', type: 'manual', drawing: 'PID-101' });
  assert.throws(() => buildGraph(duplicateNode), /Duplicate node id: P-101/);

  const duplicateLine = loadExample();
  duplicateLine.lines.push({ ...duplicateLine.lines[0] });
  assert.throws(() => buildGraph(duplicateLine), /Duplicate line id/);
});

test('lookups of unknown ids throw', () => {
  const graph = buildGraph(loadExample());
  assert.throws(() => graph.node('X'), /Unknown node: X/);
  assert.throws(() => graph.edges('X'), /Unknown node: X/);
  assert.throws(() => graph.line('X'), /Unknown line: X/);
});
