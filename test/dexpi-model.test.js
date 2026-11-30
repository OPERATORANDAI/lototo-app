// DEXPI 2.0 (CLAUDE.md step 7c): the reader gives the same plant as the 1.x reader, the official
// 2.0 reference P&ID gives the same project as 1.3 C01 (every difference named), and invalid or
// unknown 2.0 content is never dropped silently.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DexpiError, readDexpi } from '../src/core/dexpi.js';
import { prepareDexpiImport } from '../src/core/dexpi-import.js';
import { parseType } from '../src/core/dexpi-model.js';
import { emptyProject } from '../src/core/edit.js';
import { inputHash } from '../src/core/hash.js';
import { generateIsolation } from '../src/core/isolation.js';
import { generateLototo } from '../src/core/lototo.js';
import { renderLototoMarkdown } from '../src/core/lototo-render.js';
import { validateAgainstSchema } from '../src/core/schema-check.js';
import { validateProject } from '../src/core/validate.js';
import { createTranslator } from '../src/i18n/i18n.js';
import { C01, readFixture } from './helpers/dexpi.js';
import { glossary, messages, schema } from './helpers/project.js';

const REFERENCE = '2.0/reference_pid.xml';
const importFile = async (path, project = emptyProject('Test')) => (await prepareDexpiImport(project, path.split('/').pop(), readFixture(path))).project;
const COLLECTIONS = ['equipment', 'valves', 'blinds', 'junctions', 'terminals', 'lines', 'instruments', 'drains', 'vents', 'energySources'];
const codes = (issues, severity) => issues.filter((i) => i.severity === severity).map((i) => i.code);
const notesOf = (plant, code) => plant.notes.filter((n) => n.code === code);

// The user completes the imported P&ID as Controleren asks (as for 1.3 C01 in dexpi-import.test.js).
function complete(project) {
  const p = structuredClone(project);
  Object.assign(p.drawings[0], { revisionDate: '2026-10-01', asBuiltVerifiedBy: 'A. Operator', asBuiltVerifiedOn: '2026-10-20' });
  for (const t of p.terminals.filter((x) => x.kind === 'unknown')) t.kind = 'battery-limit';
  for (const l of p.lines) {
    if (l.from === 'T4750' && !l.fromSide) l.fromSide = 'Chamber-1';
    if (l.to === 'T4750' && !l.toSide) l.toSide = 'Chamber-1';
  }
  p.instruments.find((i) => i.id === 'TICSA4750.03').side = 'Chamber-1';
  return p;
}

test('the type of a 2.0 object is its class name without the package', () => {
  assert.deepEqual(parseType('Plant/Piping.BallValve'), { prefix: 'Plant', package: 'Piping', name: 'BallValve' });
  assert.deepEqual(parseType('Core/EngineeringModel'), { prefix: 'Core', package: '', name: 'EngineeringModel' });
});

test('2.0 reference P&ID: read as DEXPI 2.0.1 with drawing data, topology and what is not imported', () => {
  const plant = readDexpi(readFixture(REFERENCE));
  assert.equal(plant.format, 'dexpi2');
  assert.equal(plant.schemaVersion, '2.0.1');
  assert.deepEqual(plant.drawing, { number: '123/A93', name: 'DEXPI example PID', title: null, revision: 'R2.2' });
  assert.equal(plant.origin.system, 'P&ID Toolbox');
  assert.equal(plant.links.length, 31, '29 pipes and 2 direct connections (valve to blind flange)');
  assert.deepEqual(plant.links.filter((l) => !l.from || !l.to).map((l) => l.lineNumber), ['47130', '47131', '47140', '47141']);
  assert.deepEqual(notesOf(plant, 'E_DEXPI_OPEN_END').length, 4);
  assert.deepEqual(notesOf(plant, 'E_DEXPI_NOZZLE_CHAMBER_UNKNOWN').map((n) => n.params.nozzle).sort(), ['N1', 'N2', 'N5', 'N6'], 'tank nozzles name no chamber');
  const valves = plant.items.filter((i) => i.kind === 'valve');
  assert.deepEqual(valves.filter((v) => v.actuator).map((v) => [v.tag, v.actuator.failAction]),
    [['HV4750.01', 'FailClose'], ['PV4712.02', 'FailClose'], ['TV4750.03', 'FailOpen']].sort((a, b) => valves.findIndex((v) => v.tag === a[0]) - valves.findIndex((v) => v.tag === b[0])));
  assert.deepEqual(plant.instruments.map((i) => [i.tag, i.location.kind]), [['PI4712.01', 'item'], ['PICSA4712.02', 'item'], ['TICSA4750.03', 'equipment']]);
  const kinds = plant.notes.filter((n) => n.code.startsWith('I_DEXPI_NOT_IMPORTED')).map((n) => n.params.kind).sort();
  assert.deepEqual(kinds, ['equipmentParts', 'graphics', 'instrumentFunctions', 'loops'], 'never silent: one info per kind (HS4750.01 has no measuring point)');
  assert.deepEqual(readDexpi(readFixture(REFERENCE)), plant, 'deterministic');
});

test('cross-check: 2.0 reference P&ID gives the same project as 1.3 C01', async () => {
  const [a, b] = [await importFile(C01), await importFile(REFERENCE)];
  for (const collection of COLLECTIONS) assert.deepEqual(b[collection], a[collection], collection);

  // Differences, each explained:
  // 1. The drawing title differs in case in the two files themselves ("DEXPI Example PID" in
  //    1.3, "DEXPI example PID" in 2.0); number and revision are the same.
  const drawing = (p) => { const { dexpi, ...rest } = p.drawings[0]; return rest; };
  assert.deepEqual(drawing(a), { ...drawing(b), title: 'DEXPI Example PID' });
  // 2. The DEXPI file itself: other file (SHA-256, size), format and version.
  assert.deepEqual([a.drawings[0].dexpi.format, b.drawings[0].dexpi.format], ['proteus', 'dexpi2']);
  assert.notEqual(a.drawings[0].dexpi.file.sha256, b.drawings[0].dexpi.file.sha256);
  // 3. Import report: the same findings; DEXPI ids are written differently ("Nozzle-12" in 1.3,
  //    "Nozzle12" in 2.0) and 2.0 counts every graphic object (1.3 has 2 drawing elements).
  const report = (p) => p.drawings[0].dexpi.notes.filter((n) => n.params?.kind !== 'graphics')
    .map((n) => JSON.stringify({ ...n, refs: n.refs.map((r) => r.replace(/-/g, '')), params: JSON.parse(JSON.stringify(n.params ?? {}).replace(/(PipingNetworkSegment|PlateHeatExchanger|TubularHeatExchanger|GlobeValve|Nozzle)-(\d+)/g, '$1$2')) }));
  assert.deepEqual(report(b), report(a));
  const graphics = (p) => p.drawings[0].dexpi.notes.find((n) => n.params?.kind === 'graphics').params.count;
  assert.deepEqual([graphics(a), graphics(b)], [2, 1299]);

  // The same checks: validation, and the isolation of every equipment once completed.
  assert.deepEqual(validateProject(b, schema), validateProject(a, schema));
  const [ca, cb] = [complete(a), complete(b)];
  for (const target of a.equipment.map((e) => e.id)) {
    // Everything the same, apart from the drawing data on the LOTOTO (difference 1 and 2).
    const [ia, ib] = [generateIsolation(ca, target, schema), generateIsolation(cb, target, schema)];
    assert.deepEqual({ ...ib, drawings: null }, { ...ia, drawings: null }, target);
    assert.deepEqual(ib.drawings.map((d) => ({ ...d, title: 'DEXPI Example PID', dexpi: null })), ia.drawings.map((d) => ({ ...d, dexpi: null })), target);
  }
});

test('output hash: the same LOTOTO from 2.0 and 1.3 C01 once the drawing record is the same', async () => {
  const [a, b] = [complete(await importFile(C01)), complete(await importFile(REFERENCE))];
  const make = (p) => generateLototo(p, 'P4712', schema, { generatedAt: '2026-11-30T10:00:00Z' });
  // As imported, the LOTOTOs differ only because they come from different DEXPI files: the
  // SHA-256 of the DEXPI file is on every LOTOTO (and the drawing title differs in case).
  const [la, lb] = [await make(a), await make(b)];
  assert.notEqual(lb.outputHash, la.outputHash);
  assert.deepEqual({ ...lb, drawings: la.drawings, outputHash: null, inputHash: null }, { ...la, outputHash: null, inputHash: null });
  // With the same drawing record the projects are the same, and so are both fingerprints.
  b.drawings = structuredClone(a.drawings);
  const lb2 = await make(b);
  assert.equal(await inputHash(b), await inputHash(a));
  assert.equal(lb2.outputHash, la.outputHash);
});

test('2.0 keeps the rules of 7b: derived valve types, moved instruments, no revision date, file SHA-256, existing number refused', async () => {
  const project = await importFile(REFERENCE);
  assert.deepEqual(validateAgainstSchema(project, schema), []);
  const drawing = project.drawings[0];
  assert.equal(drawing.revisionDate, undefined);
  assert.equal(drawing.asBuiltVerifiedBy, undefined);
  assert.equal(drawing.asBuiltVerifiedOn, undefined);
  assert.match(drawing.dexpi.file.sha256, /^[0-9a-f]{64}$/);
  assert.ok(project.valves.filter((v) => v.type !== 'unknown').every((v) => v.typeFromDexpi === true));
  assert.deepEqual(project.instruments.filter((i) => i.placedFromDexpi).map((i) => [i.id, i.placedFromDexpi.from]), [['PI4712.01', 'B-001'], ['PICSA4712.02', 'B-002']]);

  const done = complete(project);
  for (const v of done.valves) if (!v.tag) v.tag = `HV-${v.id}`;
  const doc = await generateLototo(done, 'P4712', schema, { generatedAt: '2026-11-30T10:00:00Z' });
  const text = renderLototoMarkdown(doc, createTranslator({ messages: messages.en, glossary, language: 'en' }));
  assert.ok(text.includes(drawing.dexpi.file.sha256), 'SHA-256 of the DEXPI file on the LOTOTO');
  assert.ok(doc.dexpiValves.length > 0, 'isolation valves with a derived type are listed to confirm on site');

  await assert.rejects(prepareDexpiImport(project, 'again.xml', readFixture(REFERENCE)), (e) => e instanceof DexpiError && e.code === 'drawingExists');
  await assert.rejects(prepareDexpiImport(await importFile(C01), 'ref.xml', readFixture(REFERENCE)), (e) => e.code === 'drawingExists', '1.3 and 2.0 of the same drawing');
});

// ---------- small 2.0 files: invalid or unknown content is never dropped silently ----------

const obj = (type, id, ...body) => `<Object type="${type}"${id ? ` id="${id}"` : ''}>${body.join('')}</Object>`;
const comp = (property, ...objects) => `<Components property="${property}">${objects.join('')}</Components>`;
const str = (property, value) => `<Data property="${property}"><String>${value}</String></Data>`;
const enumValue = (property, value) => `<Data property="${property}"><DataReference data="${value}"/></Data>`;
const ref = (property, ...ids) => `<References property="${property}" objects="${ids.map((i) => `#${i}`).join(' ')}"/>`;
const nodes = (...ids) => comp('Nodes', ...ids.map((i) => obj('Plant/Piping.PipingNode', i)));
const pipe = (from, fromNode, to, toNode, type = 'Plant/Piping.Pipe', id = null) =>
  obj(type, id, from ? ref('SourceItem', from) : '', fromNode ? ref('SourceNode', fromNode) : '', to ? ref('TargetItem', to) : '', toNode ? ref('TargetNode', toNode) : '');
const tank = (id, tag, ...nozzles) => obj('Plant/ProcessEquipment.Tank', id, str('TagName', tag),
  comp('Nozzles', ...nozzles.map(([n, node]) => obj('Plant/ProcessEquipment.ProcessNozzle', n, str('SubTagName', n), nodes(node)))));

// A tank T1 with a line 100: nozzle N1 - <items> - nozzle N2 of tank T2.
function model({ items = '', connections = '', plant = '', version = '2.0.1', number = 'D-1' } = {}) {
  const xml = `<Model name="t" uri="http://example.org">
<Import prefix="Core" source="https://data.dexpi.org/models/${version}/Core.xml"/>
<Import prefix="Plant" source="https://data.dexpi.org/models/${version}/Plant.xml"/>
${obj('Core/EngineeringModel', null, comp('ConceptualModel', obj('Plant/PlantModel', 'PM',
    comp('MetaData', obj('Plant/Diagram.PlantMetaData', 'Meta', str('DrawingNumber', number))),
    comp('TaggedPlantItems', tank('T1', 'T1', ['N1', 'PN1']), tank('T2', 'T2', ['N2', 'PN2'])),
    comp('PipingNetworkSystems', obj('Plant/Piping.PipingNetworkSystem', 'S1', str('LineNumber', '100'),
      comp('Segments', obj('Plant/Piping.PipingNetworkSegment', 'SEG1', comp('Items', items), comp('Connections', connections))))),
    plant)))}
</Model>`;
  return new TextEncoder().encode(xml);
}
const valve = (id, type = 'Plant/Piping.BallValve', extra = '') => obj(type, id, str('PositionNumber', `HV-${id}`), nodes(`${id}a`, `${id}b`), extra);
const through = (id) => pipe('N1', 'PN1', id, `${id}a`) + pipe(id, `${id}b`, 'N2', 'PN2');

test('small 2.0 file: a manual valve between two tanks gives the same project shape as 1.x would', async () => {
  const bytes = model({ items: valve('V1'), connections: through('V1') });
  const plant = readDexpi(bytes);
  assert.deepEqual(plant.notes.filter((n) => n.severity !== 'info'), []);
  const { project } = await prepareDexpiImport(emptyProject('x'), 'x.xml', bytes);
  assert.deepEqual(project.valves.map((v) => [v.id, v.type, v.typeFromDexpi]), [['HV-V1', 'manual', true]]);
  assert.deepEqual(project.lines.map((l) => [l.from, l.to]), [['T1', 'HV-V1'], ['HV-V1', 'T2']]);
});

test('small 2.0 file: an actuating system makes a valve a control valve with its fail position', async () => {
  const system = comp('ActuatingSystems', obj('Plant/Instrumentation.ActuatingSystem', 'AS1', str('ActuatingSystemNumber', 'XV-1'),
    comp('ControlledActuator', obj('Plant/Instrumentation.ControlledActuator', 'CA1', enumValue('FailAction', 'Plant/Enumerations.FailActionClassification.FailOpen'))),
    comp('OperatedValveReference', obj('Plant/Instrumentation.OperatedValveReference', null, ref('Valve', 'V1')))));
  const bytes = model({ items: obj('Plant/Piping.GlobeValve', 'V1', nodes('V1a', 'V1b')), connections: through('V1'), plant: system });
  const { project } = await prepareDexpiImport(emptyProject('x'), 'x.xml', bytes);
  assert.deepEqual(project.valves.map((v) => [v.tag, v.type, v.failPosition]), [['XV-1', 'control', 'FO']]);
});

test('small 2.0 file: a class outside the specification is an unknown valve (error), never guessed', async () => {
  const bytes = model({ items: valve('V1', 'Plant/Piping.MagicValve'), connections: through('V1') });
  assert.deepEqual(notesOf(readDexpi(bytes), 'E_DEXPI_PIPING_CLASS_UNKNOWN').map((n) => n.params.dexpiClass), ['MagicValve']);
  const { project } = await prepareDexpiImport(emptyProject('x'), 'x.xml', bytes);
  assert.equal(project.valves[0].type, 'unknown');
});

test('small 2.0 file: a connection whose item and node do not belong together is an open end (error), never guessed', async () => {
  const bytes = model({ items: valve('V1'), connections: pipe('N1', 'PN1', 'V1', 'PN2') + pipe('V1', 'V1b', 'N2', 'PN2') });
  const plant = readDexpi(bytes);
  assert.deepEqual(notesOf(plant, 'E_DEXPI_CONNECTION_AMBIGUOUS').map((n) => n.params), [{ item: 'V1', node: 'PN2', lineNumber: '100' }]);
  const { project } = await prepareDexpiImport(emptyProject('x'), 'x.xml', bytes);
  assert.ok(codes(validateProject(project, schema), 'error').includes('E_TERMINAL_KIND_UNKNOWN'), 'blocks every LOTOTO until the user chooses');
});

test('small 2.0 file: a connection end given only by its node finds its item', () => {
  const plant = readDexpi(model({ items: valve('V1'), connections: pipe(null, 'PN1', null, 'V1a') + pipe('V1', 'V1b', 'N2', 'PN2') }));
  assert.deepEqual(plant.links.map((l) => [l.from?.ref, l.to?.ref]), [['T1', 'V1'], ['V1', 'T2']]);
  assert.deepEqual(plant.notes.filter((n) => n.severity !== 'info'), []);
});

test('small 2.0 file: an open end, an unknown reference and a reference to a non-piping object are errors', () => {
  const plant = readDexpi(model({
    items: valve('V1'),
    connections: pipe(null, null, 'V1', 'V1a') + pipe('V1', 'V1b', 'NOPE', null) + pipe('Meta', null, 'N2', 'PN2'),
  }));
  assert.equal(plant.links.flatMap((l) => [l.from, l.to]).filter((e) => e === null).length, 3, 'three open ends');
  assert.equal(notesOf(plant, 'E_DEXPI_OPEN_END').length, 2);
  assert.deepEqual(notesOf(plant, 'E_DEXPI_UNKNOWN_REFERENCE').map((n) => n.params.id).sort(), ['Meta', 'NOPE']);
});

test('small 2.0 file: an unknown connection class is an open end at each of its ends (error), never a through line', async () => {
  // A hose coupling may be open or detached: the tank and the valve are not taken as connected.
  const bytes = model({ items: valve('V1'), connections: pipe('N1', 'PN1', 'V1', 'V1a', 'Plant/Piping.HoseCoupling', 'H1') + pipe('V1', 'V1b', 'N2', 'PN2') });
  const plant = readDexpi(bytes);
  assert.deepEqual(notesOf(plant, 'E_DEXPI_CONNECTION_CLASS_UNKNOWN').map((n) => [n.severity, n.params.dexpiClass]), [['error', 'HoseCoupling']]);
  assert.deepEqual(plant.links.map((l) => [l.from?.ref, l.to?.ref]), [['T1', 'H1@from'], ['V1', 'H1@to'], ['V1', 'T2']]);
  const { project, summary } = await prepareDexpiImport(emptyProject('x'), 'x.xml', bytes);
  assert.deepEqual(project.terminals.map((t) => [t.kind, t.sourceType]), [['unknown', 'HoseCoupling'], ['unknown', 'HoseCoupling']]);
  assert.deepEqual(project.lines.map((l) => [l.from, l.to]), [['T1', 'X-001'], ['HV-V1', 'X-002'], ['HV-V1', 'T2']]);
  assert.ok(codes(validateProject(project, schema), 'error').includes('E_TERMINAL_KIND_UNKNOWN'), 'blocks every LOTOTO until the user chooses');
  assert.equal(summary.openEnds, 2);
  assert.deepEqual(summary.recognised.unknownConnection, { HoseCoupling: 2 });
});

test('small 2.0 file: an unknown connection with one open end already gives one open end with its class', () => {
  const plant = readDexpi(model({ items: valve('V1'), connections: pipe(null, null, 'V1', 'V1a', 'Plant/Piping.HoseCoupling', 'H1') + pipe('V1', 'V1b', 'N2', 'PN2') }));
  assert.deepEqual(plant.links.map((l) => [l.from?.ref ?? null, l.to?.ref ?? null]), [['V1', 'H1@to'], ['V1', 'T2']]);
});

test('small 2.0 file: an item without id, a duplicate id, unknown equipment, a drive and unknown content are all reported', async () => {
  const plant = readDexpi(model({
    items: valve('V1') + obj('Plant/Piping.GateValve', null, nodes('X1', 'X2')),
    connections: through('V1'),
    plant: comp('TaggedPlantItems', obj('Plant/ProcessEquipment.Teleporter', 'E9', str('TagName', 'Z-9')), obj('Plant/ProcessEquipment.AlternatingCurrentMotor', 'M1', str('TagName', 'M-1')))
      + comp('Gizmos', obj('Plant/Other.Gizmo', 'G1')),
  }));
  assert.equal(notesOf(plant, 'W_DEXPI_ITEM_WITHOUT_ID').length, 1);
  assert.deepEqual(notesOf(plant, 'W_DEXPI_EQUIPMENT_CLASS_UNKNOWN').map((n) => n.params.tag), ['Z-9']);
  assert.deepEqual(notesOf(plant, 'W_DEXPI_DRIVE').map((n) => n.params.tag), ['M-1']);
  assert.ok(notesOf(plant, 'I_DEXPI_NOT_IMPORTED_NAMED').some((n) => n.params.kind === 'unknownElements' && n.params.names.includes('Gizmos')));

  const duplicate = model({ items: valve('V1') + valve('T1'), connections: through('V1') });
  assert.ok(notesOf(readDexpi(duplicate), 'E_DEXPI_DUPLICATE_ID').length > 0);
  await assert.rejects(prepareDexpiImport(emptyProject('x'), 'x.xml', duplicate), (e) => e.code === 'duplicateId');
});

test('small 2.0 file: without a plant model there is nothing to read, reported as an error', () => {
  const bytes = new TextEncoder().encode('<Model name="x"><Import prefix="Core" source="https://data.dexpi.org/models/2.0.1/Core.xml"/><Object type="Core/EngineeringModel"/></Model>');
  assert.deepEqual(readDexpi(bytes).notes.map((n) => n.code), ['E_DEXPI_NO_PLANT_MODEL']);
});

test('small 2.0 file: an instrument on a pipe goes on exactly that line; on a valve it is moved and marked', async () => {
  const pif = (id, tag, at) => obj('Plant/Instrumentation.ProcessInstrumentationFunction', id,
    str('ProcessInstrumentationFunctionCategory', 'P'), str('ProcessInstrumentationFunctions', 'I'), str('ProcessInstrumentationFunctionNumber', tag),
    comp('ProcessSignalGeneratingFunctions', obj('Plant/Instrumentation.ProcessSignalGeneratingFunction', `${id}-g`, ref('SensingLocation', at))));
  const bytes = model({
    items: valve('V1'),
    connections: pipe('N1', 'PN1', 'V1', 'V1a', 'Plant/Piping.Pipe', 'P-A') + pipe('V1', 'V1b', 'N2', 'PN2', 'Plant/Piping.Pipe', 'P-B'),
    plant: comp('ProcessInstrumentationFunctions', pif('F1', '1', 'P-B'), pif('F2', '2', 'V1')),
  });
  const { project } = await prepareDexpiImport(emptyProject('x'), 'x.xml', bytes);
  assert.deepEqual(project.lines.map((l) => [l.id, l.from, l.to]), [['100', 'T1', 'HV-V1'], ['100-2', 'HV-V1', 'T2']]);
  const [pi1, pi2] = project.instruments;
  assert.deepEqual([pi1.tag, pi1.attachedTo, pi1.placedFromDexpi], ['PI1', '100-2', undefined], 'the pipe after the valve, not the first line of the segment');
  assert.deepEqual([pi2.tag, pi2.placedFromDexpi], ['PI2', { from: 'HV-V1', sourceType: 'BallValve' }]);
});

test('"P&ID toevoegen" with a 2.0 file: the same preview summary as for 1.3 C01, apart from origin and version', async () => {
  const plan = async (path) => (await prepareDexpiImport(emptyProject('x'), path.split('/').pop(), readFixture(path))).summary;
  const [a, b] = [await plan(C01), await plan(REFERENCE)];
  assert.deepEqual([b.origin, b.version], ['P&ID Toolbox', '2.0.1']);
  for (const key of ['added', 'recognised', 'openEnds', 'untaggedValves', 'derivedValves', 'notes']) assert.deepEqual(b[key], a[key], key);
  assert.deepEqual(b.drawing, { ...a.drawing, title: 'DEXPI example PID' });
});
