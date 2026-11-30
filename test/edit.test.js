import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EditError, autoNumber, deleteItem, drawingDraft, drawingDraftFor, emptyProject, findItem, isAutoNumbered, newItemId, referencesTo,
  renameId, saveItem, suggestId,
} from '../src/core/edit.js';
import { validateProject } from '../src/core/validate.js';
import { loadExample, schema } from './helpers/project.js';

const errorCode = (fn) => {
  try {
    fn();
  } catch (e) {
    assert.ok(e instanceof EditError, e.message);
    return e.code;
  }
  assert.fail('expected an EditError');
};

test('empty project has every collection and fails validation only on the missing P&ID', () => {
  const issues = validateProject(emptyProject('New'), schema);
  assert.deepEqual(issues.map((i) => i.code), ['E_NO_PID']);
});

test('references to an id are found in every reference field', () => {
  const project = loadExample();
  project.equipment[1].lototoOverrides = { noVent: [{ section: 'L-104', method: 'm', by: 'b', on: '2026-10-01' }] };
  assert.deepEqual(referencesTo(project, 'P-101'), [
    { collection: 'lines', id: 'L-103', field: 'to' },
    { collection: 'lines', id: 'L-104', field: 'from' },
    { collection: 'drains', id: 'DR-101', field: 'attachedTo' },
    { collection: 'vents', id: 'VT-103', field: 'attachedTo' },
    { collection: 'energySources', id: 'ES-101', field: 'feeds' },
  ]);
  assert.deepEqual(referencesTo(project, 'L-104').map((r) => `${r.id} ${r.field}`), ['PI-101 attachedTo', 'P-101 lototoOverrides.noVent.section']);
  assert.equal(referencesTo(project, 'PID-101').length, 3 + 7 + 4 + 13 + 5 + 5 + 1);
});

test('renaming an id updates every reference and keeps the project valid', () => {
  const project = renameId(loadExample(), 'P-101', 'P-101A');
  assert.equal(findItem(project, 'P-101'), null);
  assert.equal(findItem(project, 'P-101A').collection, 'equipment');
  assert.deepEqual(referencesTo(project, 'P-101A').length, 5);
  assert.deepEqual(validateProject(project, schema), []);
  assert.equal(findItem(loadExample(), 'P-101').item.id, 'P-101', 'input untouched');
});

test('renaming refuses a taken or invalid id', () => {
  assert.equal(errorCode(() => renameId(loadExample(), 'P-101', 'V-101')), 'E_EDIT_ID_TAKEN');
  assert.equal(errorCode(() => renameId(loadExample(), 'P-101', 'P 101')), 'E_EDIT_ID_INVALID');
  assert.equal(errorCode(() => renameId(loadExample(), 'X-1', 'X-2')), 'E_EDIT_NOT_FOUND');
});

test('adding an item: id must be free and valid', () => {
  const project = saveItem(loadExample(), 'valves', { id: 'HV-199', tag: 'HV-199', type: 'manual', drawing: 'PID-101' });
  assert.equal(findItem(project, 'HV-199').collection, 'valves');
  assert.equal(errorCode(() => saveItem(project, 'valves', { id: 'P-101', tag: 'X', type: 'manual', drawing: 'PID-101' })), 'E_EDIT_ID_TAKEN');
  assert.equal(errorCode(() => saveItem(project, 'valves', { id: '', tag: 'X' })), 'E_EDIT_ID_INVALID');
  assert.equal(errorCode(() => saveItem(project, 'documents', { id: 'D-1' })), 'E_EDIT_COLLECTION');
});

test('editing an item, including a changed id', () => {
  const p = loadExample();
  const pump = { ...findItem(p, 'P-101').item, id: 'P-201', tag: 'P-201', description: 'Renamed pump' };
  const next = saveItem(p, 'equipment', pump, 'P-101');
  assert.equal(findItem(next, 'P-201').item.description, 'Renamed pump');
  assert.equal(next.lines.find((l) => l.id === 'L-103').to, 'P-201');
  assert.deepEqual(validateProject(next, schema), []);
  assert.equal(errorCode(() => saveItem(p, 'valves', pump, 'P-101')), 'E_EDIT_NOT_FOUND');
});

test('delete is refused while the item is referenced, and lists the referrers', () => {
  const p = loadExample();
  let error;
  try {
    deleteItem(p, 'equipment', 'P-101');
  } catch (e) {
    error = e;
  }
  assert.equal(error.code, 'E_EDIT_IN_USE');
  assert.deepEqual(error.params.refs.map((r) => r.id), ['L-103', 'L-104', 'DR-101', 'VT-103', 'ES-101']);
});

test('delete of an unreferenced item', () => {
  const p = deleteItem(loadExample(), 'instruments', 'PI-101');
  assert.equal(findItem(p, 'PI-101'), null);
  assert.equal(errorCode(() => deleteItem(p, 'instruments', 'PI-101')), 'E_EDIT_NOT_FOUND');
});

test('suggested id comes from the tag and is unique', () => {
  const p = loadExample();
  assert.equal(suggestId(p, 'HV-199'), 'HV-199');
  assert.equal(suggestId(p, 'P-101'), 'P-101-2');
  assert.equal(suggestId(p, ' 2"-P 109 '), '2-P-109');
  assert.equal(suggestId(p, ''), 'item');
});

test('a new item gets its id from the tag, or the drawing number', () => {
  const p = loadExample();
  assert.equal(newItemId(p, 'valves', { tag: 'HV-199' }), 'HV-199');
  assert.equal(newItemId(p, 'valves', { tag: 'HV-101' }), 'HV-101-2');
  assert.equal(newItemId(p, 'lines', { tag: '2"-P-200' }), '2-P-200');
  assert.equal(newItemId(p, 'drawings', { number: 'PID-102' }), 'PID-102');
  assert.equal(newItemId(p, 'drawings', { number: '' }), 'PID');
});

test('an item without tag gets the next free automatic number, marked as such', () => {
  const p = loadExample();
  assert.equal(newItemId(p, 'junctions', {}), 'T-001');
  assert.equal(newItemId(p, 'junctions', { tag: '  ' }), 'T-001');
  assert.equal(newItemId(p, 'lines', {}), 'L-001');
  p.junctions.push({ id: 'T-001', drawing: 'PID-101' }, { id: 'T-003', drawing: 'PID-101' });
  assert.equal(autoNumber(p, 'T'), 'T-002');
  assert.equal(isAutoNumbered('junctions', { id: 'T-001' }), true);
  assert.equal(isAutoNumbered('junctions', { id: 'J-1', tag: 'TEE-1' }), false);
  assert.equal(isAutoNumbered('lines', { id: 'L-001', tag: '' }), true);
  assert.equal(isAutoNumbered('valves', { id: 'HV-1', tag: 'HV-1' }), false);
  // Equipment, valves, blinds and terminals may be untagged too (e.g. after a DEXPI import).
  assert.deepEqual(['equipment', 'valves', 'blinds', 'terminals'].map((c) => newItemId(p, c, {})), ['E-001', 'V-001', 'B-001', 'X-001']);
  assert.equal(isAutoNumbered('valves', { id: 'V-001' }), true);
  // Drains, vents, instruments and energy sources need a tag; they never get an automatic number.
  for (const collection of ['drains', 'vents', 'instruments', 'energySources']) {
    assert.equal(newItemId(p, collection, {}), 'item', collection);
    assert.equal(isAutoNumbered(collection, { id: 'X' }), false, collection);
  }
});

const upload = (suggestedNumber) => ({
  kind: 'drawing', mediaType: 'application/pdf', suggestedNumber,
  file: { name: `${suggestedNumber}.pdf`, mediaType: 'application/pdf', size: 3, sha256: 'a'.repeat(64), data: 'YWJj' },
});

test('drawing draft from a new file: number from the file name, marked as unchecked', () => {
  const { attachTo, draft } = drawingDraft(emptyProject('New'), upload('PID-200-001'));
  assert.equal(attachTo, null);
  assert.deepEqual(draft, {
    id: 'PID-200-001', number: 'PID-200-001', source: 'manual', file: upload('PID-200-001').file, numberFromFileName: true,
  });
});

test('drawing draft: a file whose name matches an existing drawing number is attached to that drawing', () => {
  const project = loadExample();
  const { attachTo, draft } = drawingDraft(project, upload(' pid-101-001 '));
  assert.equal(attachTo, 'PID-101');
  assert.equal(draft.revision, 'C', 'existing data is kept');
  assert.equal(draft.file.sha256, 'a'.repeat(64));
  assert.equal(draft.numberFromFileName, undefined, 'the existing number was entered by a person');
  const asNew = drawingDraftFor(project, upload('PID-101-001'), null);
  assert.equal(asNew.id, 'PID-101-001');
  assert.equal(findItem(project, asNew.id), null, 'the proposed id is free');
});

test('drawing draft without file, or with an unusable name', () => {
  assert.deepEqual(drawingDraft(loadExample()), { attachTo: null, draft: { id: 'PID', number: '', source: 'manual' } });
  assert.deepEqual(drawingDraftFor(loadExample(), { ...upload(null), suggestedNumber: null }, null).numberFromFileName, undefined);
  assert.equal(errorCode(() => drawingDraftFor(loadExample(), upload('X'), 'P-101')), 'E_EDIT_NOT_FOUND');
});

test('saving an item without a changed id does not change the given project', () => {
  const project = loadExample();
  const before = structuredClone(project);
  const next = saveItem(project, 'instruments', { ...project.instruments[0], type: 'PT' }, project.instruments[0].id);
  assert.deepEqual(project, before);
  assert.equal(next.instruments[0].type, 'PT');
});
