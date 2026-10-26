import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectFindings } from '../src/core/findings.js';
import { loadExample, schema } from './helpers/project.js';
import { VARIANT_BY_ID } from './helpers/variants.js';

const codes = (issues) => issues.map((i) => i.code);

test('sample unit: no project issues; per equipment the warnings the approver ticks off', () => {
  const findings = projectFindings(loadExample(), schema);
  assert.deepEqual(findings.issues, []);
  assert.equal(findings.blocked, false);
  assert.deepEqual(findings.equipment.map((e) => [e.id, e.possible, codes(e.errors), codes(e.warnings)]), [
    ['E-101', true, [], ['W_NO_PRESSURE_GAUGE', 'W_NO_PRESSURE_GAUGE']],
    ['P-101', true, [], ['W_NO_PRESSURE_GAUGE']],
    ['V-101', true, [], ['W_NO_PRESSURE_GAUGE']],
  ]);
  const p101 = findings.equipment.find((e) => e.id === 'P-101');
  assert.deepEqual(p101.sections, [{ number: 1, members: ['L-103', 'L-104', 'P-101'] }, { number: 2, members: ['L-105'] }]);
  assert.deepEqual(p101.warnings[0].refs, ['L-105'], 'section 2 has no gauge');
  assert.ok(codes(p101.infos).includes('I_SINGLE_BLOCK_ONLY'));
});

test('an error in one equipment envelope makes only that LOTOTO impossible', () => {
  const project = loadExample();
  project.drains = project.drains.filter((d) => d.id !== 'DR-101');
  const findings = projectFindings(project, schema);
  const status = Object.fromEntries(findings.equipment.map((e) => [e.id, [e.possible, codes(e.errors)]]));
  assert.deepEqual(status, {
    'E-101': [true, []],
    'P-101': [false, ['E_NO_DRAIN']],
    'V-101': [true, []],
  });
});

test('a project error blocks every equipment and is shown once, at project level', () => {
  const project = loadExample();
  delete project.drawings[0].revision;
  const findings = projectFindings(project, schema);
  assert.deepEqual(codes(findings.issues), ['E_PID_METADATA_INCOMPLETE']);
  assert.equal(findings.blocked, true);
  for (const e of findings.equipment) {
    assert.equal(e.possible, false, e.id);
    assert.equal(e.blockedByProject, true, e.id);
    assert.deepEqual(codes(e.errors), [], `${e.id}: the project error is not repeated`);
  }
});

test('project warnings and drawing file issues are shown once, at project level', () => {
  const project = loadExample();
  VARIANT_BY_ID.M41.apply(project);
  const fileIssue = { severity: 'error', code: 'E_DRAWING_FILE_MISMATCH', refs: ['PID-101'] };
  const findings = projectFindings(project, schema, { fileIssues: [fileIssue] });
  assert.deepEqual(codes(findings.issues), ['E_DRAWING_FILE_MISMATCH', 'W_DRAWING_NUMBER_UNCHECKED']);
  assert.equal(findings.blocked, true);
  for (const e of findings.equipment) assert.ok(!codes(e.warnings).includes('W_DRAWING_NUMBER_UNCHECKED'), e.id);
});

test('direct fixes: missing drawing data opens the field on the Documents screen', async () => {
  const { fixFor } = await import('../src/ui/fixes.js');
  const { validateProject } = await import('../src/core/validate.js');
  const project = loadExample();
  delete project.drawings[0].revision;
  project.drawings[0].asBuiltVerifiedOn = '2026-02-30';
  project.drawings[0].numberFromFileName = true;
  const fixes = validateProject(project, schema).map((i) => [i.code, fixFor(i)]);
  assert.deepEqual(fixes, [
    ['E_INVALID_DATE', { kind: 'fillIn', drawing: 'PID-101', field: 'asBuiltVerifiedOn' }],
    ['E_PID_METADATA_INCOMPLETE', { kind: 'fillIn', drawing: 'PID-101', field: 'revision' }],
    ['W_DRAWING_NUMBER_UNCHECKED', { kind: 'checkNumber', drawing: 'PID-101', field: 'number' }],
  ]);
  assert.deepEqual(fixFor({ code: 'E_NO_PID', refs: [] }), { kind: 'addPid' });
  assert.deepEqual(fixFor({ code: 'E_DRAWING_FILE_MISMATCH', refs: ['PID-101'] }), { kind: 'replaceFile', drawing: 'PID-101' });
  assert.equal(fixFor({ code: 'E_INVALID_DATE', refs: ['HV-102'], params: { field: 'isolationOverride.on' } }), null);
  assert.deepEqual(fixFor({ code: 'W_UNTAGGED_JUNCTION', refs: ['T-001'] }), { kind: 'addTag', collection: 'junctions', item: 'T-001' });
  assert.deepEqual(fixFor({ code: 'W_UNTAGGED_LINE', refs: ['L-104'] }), { kind: 'addTag', collection: 'lines', item: 'L-104' });
  assert.equal(fixFor({ code: 'E_NO_DRAIN', refs: ['L-105'] }), null);
});

test('direct fixes for what a DEXPI import leaves open: tag, connection, side, type', async () => {
  const { fixFor } = await import('../src/ui/fixes.js');
  assert.deepEqual(fixFor({ code: 'E_UNTAGGED_ISOLATION_POINT_NUMBERED', refs: ['V-003'], params: { number: 'C4' } }), { kind: 'addTag', item: 'V-003' });
  assert.deepEqual(fixFor({ code: 'E_UNTAGGED_ISOLATION_POINT', refs: ['B-001'] }), { kind: 'addTag', item: 'B-001' });
  assert.deepEqual(fixFor({ code: 'W_UNTAGGED_ITEM', refs: ['V-002'] }), { kind: 'addTag', item: 'V-002' });
  assert.deepEqual(fixFor({ code: 'E_UNTAGGED_TARGET', refs: ['E-001'] }), { kind: 'addTag', collection: 'equipment', item: 'E-001' });
  assert.deepEqual(fixFor({ code: 'E_TERMINAL_KIND_UNKNOWN', refs: ['X-003'] }), { kind: 'chooseConnection', collection: 'terminals', item: 'X-003', field: 'kind' });
  assert.deepEqual(fixFor({ code: 'E_SIDE_REQUIRED', refs: ['47124'], params: { field: 'fromSide' } }), { kind: 'chooseSide', item: '47124', field: 'fromSide' });
  assert.equal(fixFor({ code: 'E_SIDE_REQUIRED', refs: ['E-101'], params: { field: 'lototoOverrides.noDrain.side' } }), null);
  assert.deepEqual(fixFor({ code: 'W_EQUIPMENT_TYPE_FROM_DEXPI', refs: ['X-1'] }), { kind: 'chooseType', collection: 'equipment', item: 'X-1', field: 'type' });
  // Confirming a derived valve type is done on site, valve by valve: no button for it.
  assert.equal(fixFor({ code: 'W_VALVE_TYPE_FROM_DEXPI', refs: ['HV-101'] }), null);
});

test('preliminary outcome per equipment for step 3: the same isolation points and energy sources', () => {
  const p101 = projectFindings(loadExample(), schema).equipment.find((e) => e.id === 'P-101');
  assert.deepEqual(p101.preview.isolationPoints, ['HV-101', 'HV-102']);
  assert.deepEqual(p101.preview.energySources, ['ES-101']);
  assert.deepEqual(p101.preview.additionalEquipment, []);
  assert.ok(p101.preview.envelope.nodes.includes('NRV-101'));
  assert.ok(p101.preview.envelope.lines.includes('L-105'));

  const project = loadExample();
  delete project.drawings[0].revision;
  for (const e of projectFindings(project, schema).equipment) assert.equal(e.preview, null, `${e.id}: a refused LOTOTO has no outcome`);
});
