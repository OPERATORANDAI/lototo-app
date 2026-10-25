import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateProject } from '../src/core/validate.js';
import { errorCodes, loadExample, schema } from './helpers/project.js';
import { VARIANTS } from './helpers/variants.js';

test('sample unit passes validation without any issue', () => {
  assert.deepEqual(validateProject(loadExample(), schema), []);
});

test('variant catalogue: ids unique, every variant has a target and an expectation', () => {
  const ids = VARIANTS.map((v) => v.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const v of VARIANTS) {
    assert.ok(v.target, v.id);
    assert.ok(v.expect.refused || v.expect.isolation, v.id);
  }
});

for (const variant of VARIANTS) {
  const { refused } = variant.expect;
  const title = refused
    ? `${variant.id} refused with ${refused.join(', ')}: ${variant.description}`
    : `${variant.id} is structurally valid (fails only in isolation logic): ${variant.description}`;
  test(title, () => {
    const project = loadExample();
    variant.apply(project);
    const issues = validateProject(project, schema);
    assert.deepEqual(errorCodes(issues), refused ? [...refused].sort() : [], JSON.stringify(issues, null, 1));
  });
}

test('schema errors come first and stop further checks', () => {
  const project = loadExample();
  project.valves[0].type = 'gate';
  project.drawings[0].revision = '';
  const issues = validateProject(project, schema);
  assert.deepEqual(errorCodes(issues), ['E_SCHEMA']);
  assert.deepEqual(issues[0].params, { path: '/valves/0/type', keyword: 'enum', allowed: schema.$defs.valve.properties.type.enum });
});

test('a schema error is reported as refusal, never thrown', () => {
  assert.deepEqual(errorCodes(validateProject({}, schema)), ['E_SCHEMA']);
});

test('no nodes at all counts as no P&ID', () => {
  const project = loadExample();
  for (const c of ['equipment', 'valves', 'blinds', 'junctions', 'terminals', 'lines', 'drains', 'vents', 'instruments', 'energySources']) {
    project[c] = [];
  }
  assert.deepEqual(errorCodes(validateProject(project, schema)), ['E_NO_PID']);
});

test('each missing P&ID metadata field is reported separately', () => {
  const project = loadExample();
  delete project.drawings[0].revision;
  delete project.drawings[0].revisionDate;
  delete project.drawings[0].asBuiltVerifiedBy;
  delete project.drawings[0].asBuiltVerifiedOn;
  const fields = validateProject(project, schema).map((i) => i.params.field).sort();
  assert.deepEqual(fields, ['asBuiltVerifiedBy', 'asBuiltVerifiedOn', 'revision', 'revisionDate']);
});

test('invalid dates in overrides and approvals are refused too', () => {
  const project = loadExample();
  project.equipment[1].lototoOverrides = { noVent: [{ section: 'P-101', method: 'm', by: 'b', on: '2026-13-01' }] };
  project.documents.push({
    id: 'DOC-1', kind: 'lototo', target: 'P-101', generatedAt: '2026-10-25T10:00:00Z',
    inputHash: 'x', status: 'approved', approval: { by: 'b', on: '2025-02-29' },
  });
  const fields = validateProject(project, schema).filter((i) => i.code === 'E_INVALID_DATE').map((i) => i.params.field).sort();
  assert.deepEqual(fields, ['approval.on', 'lototoOverrides.noVent.on']);
});

test('energy source may feed an on-off or control valve (actuator energy)', () => {
  const project = loadExample();
  project.valves.find((v) => v.id === 'HV-102').type = 'on-off';
  project.energySources.push({ id: 'ES-2', tag: 'IA-2', kind: 'pneumatic', feeds: ['HV-102'] });
  assert.deepEqual(errorCodes(validateProject(project, schema)), []);
});

test('document for unknown equipment is a warning, not a refusal', () => {
  const project = loadExample();
  project.documents.push({
    id: 'DOC-1', kind: 'lototo', target: 'X-999', generatedAt: '2026-10-25T10:00:00Z', inputHash: 'x', status: 'concept',
  });
  const issues = validateProject(project, schema);
  assert.deepEqual(errorCodes(issues), []);
  assert.deepEqual(issues.map((i) => i.code), ['W_DOCUMENT_TARGET_UNKNOWN']);
});

test('issues are reported in a deterministic order regardless of input order', () => {
  const broken = () => {
    const p = loadExample();
    p.lines.find((l) => l.id === 'L-105').to = 'HV-999';
    p.drains.find((d) => d.id === 'DR-101').attachedTo = 'HV-101';
    p.equipment.find((e) => e.id === 'P-101').drawing = 'PID-999';
    return p;
  };
  const reversed = broken();
  for (const value of Object.values(reversed)) if (Array.isArray(value)) value.reverse();
  assert.deepEqual(validateProject(reversed, schema), validateProject(broken(), schema));
});
