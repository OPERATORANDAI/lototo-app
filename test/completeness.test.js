import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYERS, completeness, layersNotIncluded } from '../src/core/completeness.js';
import { loadExample } from './helpers/project.js';

test('sample unit has only the P&ID layer', () => {
  const result = completeness(loadExample());
  assert.deepEqual(result.present, ['pid']);
  assert.deepEqual(result.missing, ['hmb', 'hazop', 'alarms', 'interlocks', 'sfc']);
  assert.equal(result.canGenerateLototo, true);
  assert.equal(result.canGenerateSop, true);
  assert.deepEqual(result.layers.map((l) => l.id), LAYERS);
});

test('HMB data on a line makes the HMB layer present', () => {
  const project = loadExample();
  project.lines[0].hmb = { pressure_barg: 4.5 };
  assert.deepEqual(completeness(project).present, ['pid', 'hmb']);
});

test('an empty hmb object does not count', () => {
  const project = loadExample();
  project.lines[0].hmb = {};
  assert.deepEqual(completeness(project).present, ['pid']);
});

test('without drawings or without nodes there is no P&ID and no LOTOTO', () => {
  const noDrawings = loadExample();
  noDrawings.drawings = [];
  assert.equal(completeness(noDrawings).canGenerateLototo, false);
  const noNodes = loadExample();
  for (const c of ['equipment', 'valves', 'blinds', 'junctions', 'terminals']) noNodes[c] = [];
  assert.equal(completeness(noNodes).canGenerateLototo, false);
  assert.equal(completeness(noNodes).canGenerateSop, false);
});

test('LOTOTO lists every layer it does not use, also when present', () => {
  const project = loadExample();
  project.lines[0].hmb = { pressure_barg: 4.5 };
  assert.deepEqual(layersNotIncluded(project, 'lototo'), [
    { id: 'hmb', present: true },
    { id: 'hazop', present: false },
    { id: 'alarms', present: false },
    { id: 'interlocks', present: false },
    { id: 'sfc', present: false },
  ]);
  assert.throws(() => layersNotIncluded(project, 'sop-x'), /Unknown output/);
});
