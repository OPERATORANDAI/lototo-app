import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYER_ROLES, LAYERS, LAYERS_USED, completeness } from '../src/core/completeness.js';
import { outputReadiness } from '../src/core/readiness.js';
import { emptyProject } from '../src/core/edit.js';
import { errorCodes, loadExample, schema } from './helpers/project.js';

test('sample unit: LOTOTO ready, SOP not available yet but its prerequisite is met', () => {
  assert.deepEqual(outputReadiness(loadExample(), schema), {
    lototo: { ready: true, blockers: [] },
    sop: { available: false, prerequisitesMet: true },
  });
});

test('without P&ID: LOTOTO not ready because the P&ID is missing, SOP prerequisite not met', () => {
  const readiness = outputReadiness(emptyProject('New unit'), schema);
  assert.equal(readiness.lototo.ready, false);
  assert.deepEqual(errorCodes(readiness.lototo.blockers), ['E_NO_PID']);
  assert.equal(readiness.sop.prerequisitesMet, false);
});

test('incomplete P&ID metadata and structural errors block, warnings do not', () => {
  const project = loadExample();
  project.drawings[0].asBuiltVerifiedBy = '';
  project.lines[0].from = 'NOPE';
  project.documents.push({ id: 'DOC-X', kind: 'lototo', target: 'GONE', generatedAt: 'x', inputHash: 'sha256:x', status: 'concept' });
  const readiness = outputReadiness(project, schema);
  assert.equal(readiness.lototo.ready, false);
  assert.deepEqual(errorCodes(readiness.lototo.blockers), ['E_LINE_ENDPOINT_UNKNOWN', 'E_PID_METADATA_INCOMPLETE']);
  assert.ok(readiness.lototo.blockers.every((i) => i.severity === 'error'));
});

test('drawing file errors block, file infos do not', () => {
  const error = { severity: 'error', code: 'E_DRAWING_FILE_MISMATCH', refs: ['PID-101'] };
  const info = { severity: 'info', code: 'I_DRAWING_FILE_NOT_INCLUDED', refs: ['PID-101'] };
  assert.equal(outputReadiness(loadExample(), schema, { fileIssues: [info] }).lototo.ready, true);
  assert.deepEqual(outputReadiness(loadExample(), schema, { fileIssues: [info, error] }).lototo.blockers, [error]);
});

test('layer roles: every layer has a role; P&ID required for LOTOTO; SOP from SFC or P&ID', () => {
  assert.deepEqual(Object.keys(LAYER_ROLES), [...LAYERS]);
  const withRole = (role) => LAYERS.filter((l) => LAYER_ROLES[l].includes(role));
  assert.deepEqual(withRole('requiredForLototo'), ['pid']);
  assert.ok(LAYERS_USED.lototo.includes('pid'));
  assert.deepEqual(withRole('baseForSop'), ['pid', 'sfc']);
  assert.deepEqual(withRole('enriches'), ['hmb', 'hazop', 'alarms', 'interlocks']);
  assert.equal(completeness(loadExample()).canGenerateSop, true);
});

test('missing drawing data is listed in the order of the form: revision first', () => {
  const project = loadExample();
  for (const f of ['revision', 'revisionDate', 'asBuiltVerifiedBy', 'asBuiltVerifiedOn']) delete project.drawings[0][f];
  const { blockers } = outputReadiness(project, schema).lototo;
  assert.deepEqual(blockers.map((i) => i.params.field), ['revision', 'revisionDate', 'asBuiltVerifiedBy', 'asBuiltVerifiedOn']);
});
