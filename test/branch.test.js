import { test } from 'node:test';
import assert from 'node:assert/strict';
import { branchAt, convertBranch } from '../src/core/branch.js';
import { prepareDexpiImport } from '../src/core/dexpi-import.js';
import { EditError, emptyProject, keepUserPlacement } from '../src/core/edit.js';
import { generateIsolation } from '../src/core/isolation.js';
import { validateProject } from '../src/core/validate.js';
import { C01, readFixture } from './helpers/dexpi.js';
import { loadExample, schema } from './helpers/project.js';

const editError = (fn) => {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof EditError, error.message);
    return { code: error.code, params: error.params };
  }
  assert.fail('expected an EditError');
};
const c01 = async () => (await prepareDexpiImport(emptyProject('Test'), 'C01.xml', readFixture(C01))).project;

test('C01 drain branch (tee, ball valve, blind flange): refused while the pressure gauge sits on it, never moved silently', async () => {
  const project = await c01();
  assert.deepEqual(branchAt(project, 'V-005'), { problem: 'inUse', refs: [{ collection: 'instruments', id: 'PI4712.01' }] });
  assert.deepEqual(editError(() => convertBranch(project, 'V-005', { kind: 'drains', tag: 'DR-1', destination: 'open-drain' })),
    { code: 'E_BRANCH_IN_USE', params: { id: 'V-005', refs: [{ collection: 'instruments', id: 'PI4712.01' }] } });
});

test('C01 drain branch, gauge moved first: becomes a drain on the tee; valve, lines and blind flange are gone', async () => {
  const project = await c01();
  // As in the form: moving the gauge clears the mark that DEXPI placed it (keepUserPlacement).
  const gauge = project.instruments.find((i) => i.id === 'PI4712.01');
  project.instruments[project.instruments.indexOf(gauge)] = keepUserPlacement(gauge, { ...gauge, attachedTo: 'T-003' });
  assert.deepEqual(branchAt(project, 'V-005'), {
    valve: 'V-005', host: 'T-003', hostCollection: 'junctions', side: undefined,
    removed: ['V-005', '47126-5', '47126-6', 'B-001'], end: { collection: 'blinds', id: 'B-001' },
  });
  const before = structuredClone(project);
  const { project: next, id, removed } = convertBranch(project, 'V-005', { kind: 'drains', tag: ' DR-4712 ', destination: 'open-drain' });
  assert.deepEqual(project, before, 'the given project is not changed');
  assert.deepEqual(removed, ['V-005', '47126-5', '47126-6', 'B-001']);
  assert.deepEqual(next.drains, [{ tag: 'DR-4712', attachedTo: 'T-003', destination: 'open-drain', drawing: '123-A93', id: 'DR-4712' }]);
  for (const gone of removed) assert.ok(!JSON.stringify(next).includes(`"${gone}"`), `${gone} is gone`);
  // Nothing new is broken by the conversion.
  const errors = (p) => validateProject(p, schema).filter((i) => i.severity === 'error').map((i) => JSON.stringify(i));
  assert.deepEqual(errors(next), errors(project));
});

test('a valve with nothing beyond it, from a tee: a branch too (vent or drain open to the air)', async () => {
  const project = await c01();
  const branch = branchAt(project, 'V-004');
  assert.deepEqual([branch.host, branch.removed, branch.end], ['T-001', ['V-004', '47126-2'], null]);
  const { project: next } = convertBranch(project, 'V-004', { kind: 'vents', tag: 'VT-4712', destination: 'atmosphere' });
  assert.deepEqual(next.vents.map((v) => [v.id, v.attachedTo]), [['VT-4712', 'T-001']]);
});

test('what is not a drain or vent branch is refused with the reason', async () => {
  const project = await c01();
  assert.deepEqual(branchAt(project, 'V-003'), { problem: 'endNotOpen' }, 'an in-line valve between check valve and pump');
  assert.deepEqual(branchAt(project, 'V-002'), { problem: 'notIsolating' }, 'a check valve');
  assert.deepEqual(branchAt(project, 'PV4712.02'), { problem: 'notIsolating' }, 'a control valve');
  assert.deepEqual(branchAt(project, 'T4750'), { problem: 'notAValve' });
  assert.equal(editError(() => convertBranch(project, 'V-004', { kind: 'vents', tag: ' ', destination: 'atmosphere' })).code, 'E_BRANCH_TAG_REQUIRED');
  assert.equal(editError(() => convertBranch(project, 'V-004', { kind: 'instruments', tag: 'X', destination: 'atmosphere' })).code, 'E_EDIT_COLLECTION');
});

test('a drain branch on equipment becomes a drain on that equipment and counts for its section', () => {
  const project = loadExample();
  // P-101 without its own drain, with a drain branch drawn as valve and blind flange instead.
  project.drains = project.drains.filter((d) => d.id !== 'DR-101');
  project.valves.push({ id: 'HV-DR1', tag: 'HV-DR1', type: 'manual', body: 'ball', drawing: 'PID-101' });
  project.blinds.push({ id: 'BF-DR1', tag: 'BF-DR1', type: 'blind-flange', drawing: 'PID-101' });
  project.lines.push(
    { id: 'L-DR1', from: 'P-101', to: 'HV-DR1', drawing: 'PID-101' },
    { id: 'L-DR2', from: 'HV-DR1', to: 'BF-DR1', drawing: 'PID-101' },
  );
  const before = generateIsolation(project, 'P-101', schema);
  assert.ok(before.isolationPoints.some((p) => p.ref === 'HV-DR1'), 'drawn as a branch, the drain valve is an isolation point');
  assert.ok(before.issues.some((i) => i.code === 'E_NO_DRAIN'));

  const { project: next } = convertBranch(project, 'HV-DR1', { kind: 'drains', tag: 'HV-DR1', destination: 'open-drain' });
  assert.deepEqual(next.drains.find((d) => d.id === 'HV-DR1'), { tag: 'HV-DR1', attachedTo: 'P-101', destination: 'open-drain', drawing: 'PID-101', id: 'HV-DR1' });
  const after = generateIsolation(next, 'P-101', schema);
  assert.equal(after.ok, true);
  assert.deepEqual(after.isolationPoints.map((p) => p.ref), ['HV-101', 'HV-102']);
  assert.ok(after.drains.includes('HV-DR1'));
});

test('on equipment with sides the drain keeps the side of its branch line', () => {
  const project = loadExample();
  project.valves.push({ id: 'HV-DR2', tag: 'HV-DR2', type: 'manual', drawing: 'PID-101' });
  project.lines.push({ id: 'L-DR3', from: 'E-101', fromSide: 'cooling-water', to: 'HV-DR2', drawing: 'PID-101' });
  const { project: next } = convertBranch(project, 'HV-DR2', { kind: 'drains', tag: 'DR-CW', destination: 'open-drain' });
  assert.deepEqual(next.drains.find((d) => d.id === 'DR-CW').side, 'cooling-water');
});
