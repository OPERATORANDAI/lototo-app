// Practical test part A: the DEXPI reference P&ID C01, completed by a script of edits through the
// app's own functions (test/fixtures/completed/c01-completion.js), gives a usable LOTOTO for every
// equipment item. Not in the regression baseline (waiting for the user's decision).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareDexpiImport } from '../src/core/dexpi-import.js';
import { verifyDrawingFiles } from '../src/core/drawing-file.js';
import { emptyProject, isAutoNumbered } from '../src/core/edit.js';
import { inputHash } from '../src/core/hash.js';
import { parseProjectFile } from '../src/core/project-file.js';
import { ERROR } from '../src/core/issues.js';
import { validateProject } from '../src/core/validate.js';
import { CHANGES, MARK, PROJECT_NAME, applyChanges, completedC01 } from './fixtures/completed/c01-completion.js';
import { PROJECT_FILE, loadCompletedC01, reviewLototos } from './fixtures/completed/review.js';
import { C01, readFixture } from './helpers/dexpi.js';
import { schema } from './helpers/project.js';

const imported = async () => (await prepareDexpiImport(emptyProject(PROJECT_NAME), 'C01V04-VER.EX01.xml', readFixture(C01))).project;
const { project, lototos } = await reviewLototos();

test('every change has a reason', () => {
  assert.ok(CHANGES.length > 0);
  for (const change of CHANGES) assert.ok(change.why.length > 20 && typeof change.do === 'function');
});

test('the completed project has no errors and every LOTOTO is usable', () => {
  assert.deepEqual(validateProject(project, schema).filter((i) => i.severity === ERROR), []);
  assert.deepEqual(lototos.map((l) => l.id), ['H1007', 'H1008', 'P4711', 'P4712', 'T4750']);
  for (const { id, doc } of lototos) {
    const errors = doc.issueGroups.flatMap((g) => [g.main, ...g.related]).filter((i) => i.severity === ERROR);
    assert.deepEqual(errors, [], id);
    assert.ok(doc.usable && doc.steps.length > 0 && doc.sections.length > 0, id);
  }
});

test('everything added is marked as fictitious; nothing from the DEXPI file is removed except the converted branch', async () => {
  const before = await imported();
  const ids = (p, c) => new Set(p[c].map((i) => i.id));
  for (const collection of ['valves', 'drains', 'vents', 'energySources']) {
    for (const item of project[collection].filter((i) => !ids(before, collection).has(i.id))) {
      const text = item.description ?? item.isolationDevice?.location;
      assert.ok(text?.startsWith(MARK), `${collection} ${item.id}`);
    }
  }
  for (const terminal of project.terminals.filter((t) => t.kind !== before.terminals.find((b) => b.id === t.id).kind)) {
    assert.ok(terminal.connectsTo.startsWith(MARK), terminal.id);
  }
  // Valves of the drawing that got a tag say so; the only valve removed is V-004 (now drain DR4712.01).
  for (const valve of project.valves.filter((v) => ids(before, 'valves').has(v.id) && isAutoNumbered('valves', before.valves.find((b) => b.id === v.id)) && v.tag)) {
    assert.ok(valve.description.startsWith(MARK), valve.id);
  }
  assert.deepEqual([...ids(before, 'valves')].filter((id) => !ids(project, 'valves').has(id)), ['V-004']);
  for (const collection of ['equipment', 'junctions', 'instruments', 'blinds']) assert.equal(project[collection].length, before[collection].length, collection);
});

test('drawing data: as-built marked, revision as in the DEXPI file', () => {
  const [drawing] = project.drawings;
  assert.equal(drawing.revision, 'R2.2');
  assert.equal(drawing.asBuiltVerifiedBy, MARK);
});

test('valve types from DEXPI are not confirmed: the warning stays on the LOTOTO', async () => {
  const before = await imported();
  for (const valve of before.valves.filter((v) => v.typeFromDexpi && v.id !== 'V-004')) {
    const after = project.valves.find((v) => v.id === valve.id);
    assert.equal(after.typeFromDexpi, true, valve.id);
    assert.equal(after.type, valve.type, valve.id);
  }
  const p4712 = lototos.find((l) => l.id === 'P4712').doc;
  assert.deepEqual(p4712.dexpiValves.map((v) => v.id).sort(), ['V-003', 'V-005', 'V-006']);
});

test('the completion is reproducible and does not change the imported project', async () => {
  const base = await imported();
  const copy = structuredClone(base);
  const completed = applyChanges(base);
  assert.deepEqual(base, copy, 'every edit returns a new project');
  assert.equal(await inputHash(await completedC01(readFixture(C01))), await inputHash(completed));
  assert.equal(await inputHash(await loadCompletedC01()), await inputHash(project));
});

test('the drawing image of C01 is attached to drawing 123/A93 and matches its record', async () => {
  const [drawing] = project.drawings;
  assert.equal(drawing.file.name, 'C01V04-VER.EX01.png');
  assert.equal(drawing.file.mediaType, 'image/png');
  assert.ok(drawing.file.data, 'the image is in the project, so "Tekening" can show it');
  assert.deepEqual((await verifyDrawingFiles(project)).filter((i) => i.severity === ERROR), []);
});

test('c01-completed.json opens in the app as a project file, with drawing files that match', async () => {
  const opened = parseProjectFile(readFileSync(PROJECT_FILE, 'utf8'), schema);
  assert.deepEqual(validateProject(opened, schema).filter((i) => i.severity === ERROR), []);
  assert.deepEqual((await verifyDrawingFiles(opened)).filter((i) => i.severity === ERROR), []);
  assert.ok(opened.drawings[0].file.data && opened.drawings[0].dexpi.file.data);
});

