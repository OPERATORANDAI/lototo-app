import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DexpiError, readDexpi } from '../src/core/dexpi.js';
import { planDexpiImport, prepareDexpiImport } from '../src/core/dexpi-import.js';
import { verifyDrawingFiles } from '../src/core/drawing-file.js';
import { confirmPlacement, deleteItem, emptyProject, keepUserPlacement, keepUserType, renameId } from '../src/core/edit.js';
import { inputHash } from '../src/core/hash.js';
import { generateIsolation } from '../src/core/isolation.js';
import { generateLototo } from '../src/core/lototo.js';
import { lototoCard, warningCount } from '../src/core/lototo-card.js';
import { renderLototoMarkdown } from '../src/core/lototo-render.js';
import { parseProjectFile, serializeProject } from '../src/core/project-file.js';
import { validateAgainstSchema } from '../src/core/schema-check.js';
import { validateProject } from '../src/core/validate.js';
import { createTranslator } from '../src/i18n/i18n.js';
import { C01, dexpiFixtures, readFixture } from './helpers/dexpi.js';
import { glossary, loadExample, messages, schema } from './helpers/project.js';

const importFixture = (path, project = emptyProject('Test')) => prepareDexpiImport(project, path.split('/').pop(), readFixture(path));
const refusal = async (promise) => {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof DexpiError, error.message);
    return { code: error.code, params: error.params };
  }
  assert.fail('expected a DexpiError');
};
const byId = (project, collection, id) => project[collection].find((i) => i.id === id);
const codes = (issues, severity) => issues.filter((i) => i.severity === severity).map((i) => i.code);

test('C01: a new drawing with source dexpi, its DEXPI file and the import report', async () => {
  const bytes = readFixture(C01);
  const { project, drawingId, summary } = await importFixture(C01);
  const drawing = byId(project, 'drawings', drawingId);
  assert.deepEqual({ ...drawing, dexpi: undefined }, {
    id: '123-A93', number: '123/A93', title: 'DEXPI Example PID', revision: 'R2.2', source: 'dexpi', dexpi: undefined,
  });
  // Revision date and as-built verification never come from DEXPI.
  assert.equal(drawing.revisionDate, undefined);
  assert.equal(drawing.asBuiltVerifiedBy, undefined);
  const { file, notes, ...meta } = drawing.dexpi;
  assert.deepEqual(meta, { format: 'proteus', application: 'Dexpi', applicationVersion: '1.3.1', schemaVersion: '4.1.1', originatingSystem: 'P&ID Toolbox' });
  assert.deepEqual([file.name, file.mediaType, file.size], ['C01V04-VER.EX01.xml', 'application/xml', bytes.length]);
  assert.deepEqual(await verifyDrawingFiles(project), [], 'the embedded DEXPI file matches its hash');
  // Report refs point to project ids where the item was imported.
  const chamberNotes = notes.filter((n) => n.code === 'E_DEXPI_NOZZLE_CHAMBER_UNKNOWN');
  assert.ok(chamberNotes.length === 4 && chamberNotes.every((n) => n.refs[0] === 'T4750'));
  assert.deepEqual(summary.added, { equipment: 5, valves: 11, blinds: 2, junctions: 5, terminals: 6, lines: 30, drains: 0, vents: 0, instruments: 3 });
  assert.deepEqual([summary.openEnds, summary.untaggedValves, summary.derivedValves], [4, 7, 11]);
  assert.deepEqual(validateAgainstSchema(project, schema), []);
});

test('C01: equipment with sides from its chambers; valves with derived type, tag or automatic number and their DEXPI number', async () => {
  const { project } = await importFixture(C01);
  assert.deepEqual(project.equipment.map((e) => [e.id, e.type, e.sourceType, e.sides?.map((s) => s.id) ?? null]), [
    ['H1007', 'heat-exchanger', 'PlateHeatExchanger', ['Chamber-1', 'Chamber-2']],
    ['H1008', 'heat-exchanger', 'TubularHeatExchanger', ['Chamber-1', 'Chamber-2']],
    ['P4711', 'pump', 'CentrifugalPump', null],
    ['P4712', 'pump', 'ReciprocatingPump', null],
    ['T4750', 'tank', 'Tank', ['Chamber-1', 'Chamber-2']],
  ]);
  const valve = (id) => byId(project, 'valves', id);
  assert.deepEqual(valve('PV4712.02'), {
    id: 'PV4712.02', tag: 'PV4712.02', drawing: '123-A93', type: 'control', body: 'globe', failPosition: 'FC',
    sourceType: 'GlobeValve', sourceNumber: 'C1', typeFromDexpi: true,
  });
  // A hand valve without plant tag: automatic number, never the C-number as tag.
  assert.deepEqual(valve('V-003'), {
    id: 'V-003', drawing: '123-A93', type: 'manual', body: 'ball', sourceType: 'BallValve', sourceNumber: 'C4',
    description: '73KH12', typeFromDexpi: true,
  });
  assert.deepEqual(valve('V-002').type, 'check');
  assert.deepEqual(valve('SV-104.01').type, 'safety');
  assert.deepEqual(project.blinds.map((b) => [b.id, b.type, b.sourceNumber]), [['B-001', 'blind-flange', 'C6'], ['B-002', 'blind-flange', 'C11']]);
});

test('C01: lines between nodes, the reducer taken into its line, open ends as terminals of unknown kind', async () => {
  const { project } = await importFixture(C01);
  const line = (id) => byId(project, 'lines', id);
  assert.deepEqual(line('47124-3'), {
    id: '47124-3', tag: '47124', from: 'V-002', to: 'V-003', medium: 'MNc', nominalSize: 'DN 80 / DN 50', drawing: '123-A93',
  });
  assert.deepEqual([line('47122').to, line('47122').toSide], ['H1007', 'Chamber-1']);
  assert.equal(line('47123-2').toSide, undefined, 'the tank nozzle has no chamber in the file: no side');
  assert.deepEqual(project.terminals.filter((t) => t.kind === 'unknown').map((t) => t.id), ['X-003', 'X-004', 'X-005', 'X-006']);
  assert.deepEqual(project.terminals.filter((t) => t.kind === 'off-page').map((t) => t.sourceType), ['FlowInPipeOffPageConnector', 'FlowOutPipeOffPageConnector']);
  // The drain branch stays what DEXPI draws (decision 2).
  assert.deepEqual([line('47126-5').from, line('47126-5').to, line('47126-6').to], ['T-003', 'V-005', 'B-001']);
  // An instrument on a blind flange goes on its line, one in a nozzle on the equipment.
  assert.deepEqual(project.instruments.map((i) => [i.id, i.type, i.attachedTo]), [
    ['PI4712.01', 'PI', '47126-6'], ['PICSA4712.02', 'PICSA', '47126-12'], ['TICSA4750.03', 'TICSA', 'T4750'],
  ]);
  // That move is never silent: the instrument keeps where DEXPI had it (CLAUDE.md step 7b, point 4).
  assert.deepEqual(project.instruments.map((i) => i.placedFromDexpi ?? null), [
    { from: 'B-001', sourceType: 'BlindFlange' }, { from: 'B-002', sourceType: 'BlindFlange' }, null,
  ]);
  const report = byId(project, 'drawings', '123-A93').dexpi.notes;
  assert.deepEqual(report.find((n) => n.code === 'I_DEXPI_FITTINGS_IN_LINE').params, { count: 1, names: ['PipeReducer'] });
});

test('C01: what is not known blocks the LOTOTO, with readable reasons, until the user puts it right', async () => {
  const { project } = await importFixture(C01);
  const issues = validateProject(project, schema);
  const errors = codes(issues, 'error');
  assert.deepEqual([...new Set(errors)].sort(), ['E_PID_METADATA_INCOMPLETE', 'E_SIDE_REQUIRED', 'E_TERMINAL_KIND_UNKNOWN']);
  assert.equal(errors.filter((c) => c === 'E_TERMINAL_KIND_UNKNOWN').length, 4);
  assert.equal(errors.filter((c) => c === 'E_SIDE_REQUIRED').length, 5);
  const t = createTranslator({ messages: messages.nl, glossary, language: 'nl' });
  const text = renderLototoMarkdown(await generateLototo(project, 'P4712', schema, { generatedAt: '2026-10-26T10:00:00Z' }), t);
  assert.match(text, /Open leidingeinde X-003 \(automatisch nummer, niet op de tekening\): de aansluiting is onbekend/);
});

// The user completes the imported P&ID as Controleren asks.
function completeC01(project) {
  const p = structuredClone(project);
  Object.assign(p.drawings.find((d) => d.id === '123-A93'), { revisionDate: '2026-10-01', asBuiltVerifiedBy: 'A. Operator', asBuiltVerifiedOn: '2026-10-20' });
  for (const t of p.terminals.filter((x) => x.kind === 'unknown')) t.kind = 'battery-limit';
  for (const l of p.lines) {
    if (l.from === 'T4750' && !l.fromSide) l.fromSide = 'Chamber-1';
    if (l.to === 'T4750' && !l.toSide) l.toSide = 'Chamber-1';
  }
  p.instruments.find((i) => i.id === 'TICSA4750.03').side = 'Chamber-1';
  return p;
}

test('C01 completed: isolation valve without tag is an error naming line and DEXPI number; derived types asked per valve', async () => {
  const project = completeC01((await importFixture(C01)).project);
  assert.deepEqual(codes(validateProject(project, schema), 'error'), []);
  const result = generateIsolation(project, 'P4712', schema);
  assert.equal(result.refused, false);
  const untagged = result.issues.find((i) => i.code === 'E_UNTAGGED_ISOLATION_POINT_NUMBERED' && i.refs[0] === 'V-003');
  assert.deepEqual(untagged.params, { lines: ['47124-3', '47124-4'], between: ['P4712', 'V-002'], number: 'C4' });
  const t = createTranslator({ messages: messages.nl, glossary, language: 'nl' });
  const doc = await generateLototo(project, 'P4712', schema, { generatedAt: '2026-10-26T10:00:00Z' });
  const text = renderLototoMarkdown(doc, t);
  assert.match(text, /Isolatiepunt V-003 \(automatisch nummer, niet op de tekening\) heeft geen tag\. Op de tekening: leiding 47124, C4/);

  // With the tags filled in, the error is gone and each derived isolation valve is to be confirmed.
  const tagged = structuredClone(project);
  for (const v of tagged.valves) if (!v.tag) v.tag = `HV-${v.id}`;
  const after = generateIsolation(tagged, 'P4712', schema);
  assert.ok(!after.issues.some((i) => i.code.startsWith('E_UNTAGGED')));
  const points = after.isolationPoints.filter((p) => p.kind === 'valve').map((p) => p.ref);
  assert.deepEqual(after.issues.filter((i) => i.code === 'W_VALVE_TYPE_FROM_DEXPI').map((i) => i.refs[0]), points);
});

test('the user setting a valve type ends the "derived from DEXPI" mark; saving without a change keeps it', () => {
  const before = { id: 'V-1', type: 'manual', typeFromDexpi: true };
  assert.deepEqual(keepUserType(before, { id: 'V-1', type: 'manual', typeFromDexpi: true, tag: 'HV-1' }), { id: 'V-1', type: 'manual', typeFromDexpi: true, tag: 'HV-1' });
  assert.deepEqual(keepUserType(before, { id: 'V-1', type: 'control', typeFromDexpi: true }), { id: 'V-1', type: 'control' });
  assert.deepEqual(keepUserType(null, { id: 'V-2', type: 'manual' }), { id: 'V-2', type: 'manual' });
});

test('the DEXPI file counts like the drawing file: only its SHA-256 for the input hash, optional in the export', async () => {
  const { project } = await importFixture(C01);
  const small = parseProjectFile(serializeProject(project, { omitDrawingFiles: true }), schema);
  const drawing = small.drawings.find((d) => d.id === '123-A93');
  assert.equal(drawing.dexpi.file.data, undefined);
  assert.equal(drawing.dexpi.file.sha256, project.drawings.find((d) => d.id === '123-A93').dexpi.file.sha256);
  assert.equal(await inputHash(small), await inputHash(project), 'an approval stays valid');
  assert.deepEqual((await verifyDrawingFiles(small)).map((i) => i.code), ['I_DEXPI_FILE_NOT_INCLUDED']);
  const damaged = structuredClone(project);
  damaged.drawings.find((d) => d.id === '123-A93').dexpi.file.size += 1;
  assert.deepEqual((await verifyDrawingFiles(damaged)).map((i) => [i.code, i.params.field]), [['E_DEXPI_FILE_MISMATCH', 'size']]);
  const other = structuredClone(project);
  other.drawings.find((d) => d.id === '123-A93').dexpi.file.sha256 = 'f'.repeat(64);
  assert.notEqual(await inputHash(other), await inputHash(project), 'another DEXPI file voids an approval');
});

test('import into a project with a drawing: ids stay unique; the same drawing number again is refused', async () => {
  const example = loadExample();
  const { project } = await importFixture(C01, example);
  assert.equal(project.drawings.length, 2);
  const ids = ['equipment', 'valves', 'blinds', 'junctions', 'terminals', 'lines', 'instruments'].flatMap((c) => project[c].map((i) => i.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(example.drawings.length, 1, 'the given project is not changed');
  assert.deepEqual(await refusal(importFixture(C01, project)), { code: 'drawingExists', params: { number: '123/A93' } });
});

test('a file that cannot be read in is refused with the reason; nothing is added', async () => {
  const model3 = new TextEncoder().encode('<Model name="x"><Import prefix="Plant" source="https://data.dexpi.org/models/3.1/Plant.xml"/></Model>');
  assert.deepEqual(await refusal(prepareDexpiImport(emptyProject('x'), 'x.xml', model3)), { code: 'dexpiVersion', params: { version: '3.1' } });
  assert.deepEqual(await refusal(importFixture('1.2/I11 Measurement/I11V01_AUD.EX01I.xml')), { code: 'duplicateId', params: { ids: ['XMP_1111'] } });
  const broken = await refusal(prepareDexpiImport(emptyProject('x'), 'x.xml', new TextEncoder().encode('<PlantModel><a></PlantModel>')));
  assert.equal(broken.code, 'notXml');
});

test('drawing number from the file name when DEXPI has none, marked as unchecked', async () => {
  const { project } = await importFixture('1.3/E03 Pump With Nozzles/E03V01-VER.EX01.xml');
  assert.deepEqual(project.drawings.map((d) => [d.number, d.numberFromFileName]), [['E03V01-VER.EX01', true]]);
  assert.ok(codes(validateProject(project, schema), 'warning').includes('W_DRAWING_NUMBER_UNCHECKED'));
});

test('every official DEXPI 1.x example: imported, schema-valid, deterministic, nothing dropped silently', async () => {
  for (const path of dexpiFixtures().filter((f) => !f.startsWith('2.0/'))) {
    const bytes = readFixture(path);
    const plant = readDexpi(bytes);
    if (plant.notes.some((n) => n.code === 'E_DEXPI_DUPLICATE_ID')) continue;
    const file = { name: 'f.xml', mediaType: 'application/xml', size: bytes.length, sha256: 'a'.repeat(64) };
    const { project } = planDexpiImport(emptyProject('Test'), plant, file);
    assert.deepEqual(validateAgainstSchema(project, schema), [], path);
    assert.deepEqual(planDexpiImport(emptyProject('Test'), readDexpi(bytes), file).project, project, `${path}: same file, same project`);
    // Every piping item is in the project, taken into a line or listed in the report.
    const report = project.drawings[0].dexpi.notes;
    const fittings = report.find((n) => n.code === 'I_DEXPI_FITTINGS_IN_LINE')?.params.count ?? 0;
    const notConnected = report.filter((n) => n.code === 'I_DEXPI_ITEM_NOT_CONNECTED').length;
    const nodes = ['valves', 'blinds', 'junctions'].reduce((n, c) => n + project[c].length, 0)
      + project.terminals.filter((t) => t.kind !== 'unknown' || t.sourceType).length;
    assert.equal(nodes + fittings + notConnected, plant.items.length, `${path}: items`);
    // Every open end of the file is a terminal of unknown kind; none is made up.
    const openEnds = plant.links.filter((l) => !(l.from === null && l.to === null))
      .reduce((n, l) => n + (l.from === null) + (l.to === null), 0);
    assert.equal(project.terminals.filter((t) => t.kind === 'unknown' && !t.sourceType).length, openEnds, `${path}: open ends`);
    // A valve type is always either derived (to confirm on site) or unknown (error).
    for (const valve of project.valves) assert.ok(valve.typeFromDexpi === true || valve.type === 'unknown', `${path}: ${valve.id}`);
  }
});

// ---------- Instruments moved from a valve, blind or terminal (CLAUDE.md step 7b, point 4) ----------

const I01 = '1.3/I01 Measurement/I01V01-VER.EX01.xml';

// The user completes the imported I01 as Controleren asks.
async function completedI01() {
  const { project } = await importFixture(I01);
  const p = structuredClone(project);
  for (const d of p.drawings) Object.assign(d, { revision: d.revision || 'A', revisionDate: '2026-10-01', asBuiltVerifiedBy: 'A. Operator', asBuiltVerifiedOn: '2026-10-20' });
  for (const t of p.terminals.filter((x) => x.kind === 'unknown')) t.kind = 'battery-limit';
  assert.deepEqual(codes(validateProject(p, schema), 'error'), []);
  return p;
}
const movedWarnings = (project, target) => generateIsolation(project, target, schema).issues
  .filter((i) => i.code === 'W_INSTRUMENT_MOVED_FROM_DEXPI').map((i) => ({ refs: i.refs, params: i.params }));

test('I01: the level gauge on a blind flange is placed on its line, and the tank LOTOTO asks to check on which side it sits', async () => {
  const project = await completedI01();
  const gauge = byId(project, 'instruments', 'LI01');
  assert.deepEqual([gauge.attachedTo, gauge.placedFromDexpi], ['L-001', { from: 'B-001', sourceType: 'BlindFlange' }]);
  assert.deepEqual(movedWarnings(project, 'T01'), [{ refs: ['LI01'], params: { from: 'B-001', line: 'L-001' } }]);
  const doc = await generateLototo(project, 'T01', schema, { generatedAt: '2026-11-30T10:00:00Z' });
  const nl = renderLototoMarkdown(doc, createTranslator({ messages: messages.nl, glossary, language: 'nl' }));
  // A warning: on the card in "Let op" with a tick box, counted for the approver; in the Markdown
  // in the list of issues, which the approver acknowledges like every warning.
  const card = lototoCard(doc);
  const onCard = card.warnings.flatMap((g) => [g.main, ...g.related]).filter((i) => i.code === 'W_INSTRUMENT_MOVED_FROM_DEXPI');
  assert.deepEqual(onCard.map((i) => i.refs), [['LI01']]);
  const withoutIt = lototoCard(await generateLototo(confirmPlacement(project, 'LI01'), 'T01', schema, { generatedAt: '2026-11-30T10:00:00Z' }));
  assert.equal(warningCount(card), warningCount(withoutIt) + 1);
  const nlLine = nl.split('\n').find((l) => l.includes('Instrument LI01 zat in DEXPI'));
  assert.ok(nlLine?.startsWith('- **WAARSCHUWING** — '), nlLine);
  assert.ok(nlLine.endsWith('Instrument LI01 zat in DEXPI op of naast B-001 (automatisch nummer, niet op de tekening) en is op leiding L-001 (automatisch nummer, niet op de tekening) gezet. Controleer ter plaatse aan welke zijde het zit.'), nlLine);
  const en = renderLototoMarkdown(doc, createTranslator({ messages: messages.en, glossary, language: 'en' }));
  assert.ok(en.includes('Instrument LI01 was on or next to B-001 (automatic number, not on the drawing) in DEXPI and has been placed on line L-001 (automatic number, not on the drawing). Check on site on which side it sits.'));
});

test('confirming the location of one instrument ends its warning and voids an approval; the others stay marked', async () => {
  const project = await completedI01();
  project.instruments.push({ ...structuredClone(byId(project, 'instruments', 'LI01')), id: 'LI02', tag: 'LI02' });
  assert.deepEqual(movedWarnings(project, 'T01').map((w) => w.refs[0]), ['LI01', 'LI02']);
  const confirmed = confirmPlacement(project, 'LI01');
  assert.equal(byId(confirmed, 'instruments', 'LI01').placedFromDexpi, undefined);
  assert.equal(byId(confirmed, 'instruments', 'LI01').attachedTo, 'L-001', 'the location itself is unchanged');
  assert.deepEqual(movedWarnings(confirmed, 'T01').map((w) => w.refs[0]), ['LI02'], 'only that one instrument is confirmed');
  assert.notEqual(await inputHash(confirmed), await inputHash(project), 'confirming changes the input, so an approval lapses');
  assert.ok(byId(project, 'instruments', 'LI01').placedFromDexpi, 'the given project is not changed');
  assert.equal(confirmPlacement(confirmed, 'LI01'), confirmed, 'confirming again changes nothing');
  assert.throws(() => confirmPlacement(project, 'T01'), /E_EDIT_NOT_FOUND/);
});

test('changing where a moved instrument is attached (item or side) ends the mark; saving without a change keeps it', () => {
  const before = { id: 'PI-1', attachedTo: 'L-1', placedFromDexpi: { from: 'B-1' } };
  assert.deepEqual(keepUserPlacement(before, { ...before, tag: 'PI-1' }), { ...before, tag: 'PI-1' });
  assert.deepEqual(keepUserPlacement(before, { ...before, attachedTo: 'L-2' }), { id: 'PI-1', attachedTo: 'L-2' });
  assert.deepEqual(keepUserPlacement(before, { ...before, side: 'shell' }), { id: 'PI-1', attachedTo: 'L-1', side: 'shell' });
  assert.deepEqual(keepUserPlacement(null, { id: 'PI-2', attachedTo: 'L-1' }), { id: 'PI-2', attachedTo: 'L-1' });
});

test('where a moved instrument came from follows a rename but never blocks deleting that item', async () => {
  const project = await completedI01();
  const renamed = renameId(project, 'B-001', 'BF-1');
  assert.equal(byId(renamed, 'instruments', 'LI01').placedFromDexpi.from, 'BF-1');
  const blind = byId(project, 'blinds', 'B-001');
  const withoutRefs = structuredClone(project);
  withoutRefs.lines = withoutRefs.lines.filter((l) => l.from !== blind.id && l.to !== blind.id);
  assert.doesNotThrow(() => deleteItem(withoutRefs, 'blinds', 'B-001'));
});

test('a project file without the new field still opens; one with it passes the schema', async () => {
  assert.deepEqual(validateAgainstSchema(loadExample(), schema), []);
  const project = await completedI01();
  assert.deepEqual(validateAgainstSchema(project, schema), []);
});
