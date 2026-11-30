import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLIND_TYPES, CHECK_VALVE_CLASSES, EQUIPMENT_TYPES, FITTING_CLASSES, OFF_PAGE_CLASSES, SAFETY_VALVE_CLASSES,
  TEE_CLASSES, VALVE_BODIES, DRIVE_CLASSES, classifyPipingItem, deriveValve,
} from '../src/core/dexpi-classes.js';
import { DexpiError, readDexpi, summarizeDexpi } from '../src/core/dexpi.js';
import { decodeXml, descendants, parseXml } from '../src/core/xml.js';
import { formatIssue } from '../src/core/lototo-render.js';
import { createTranslator } from '../src/i18n/i18n.js';
import { C01, dexpiFixtures, readFixture } from './helpers/dexpi.js';
import { glossary, messages } from './helpers/project.js';

const read = (path) => readDexpi(readFixture(path));
const byRef = (list, ref) => list.find((x) => x.ref === ref);
const notesOf = (plant, code) => plant.notes.filter((n) => n.code === code);
const refusal = (fn) => {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof DexpiError, error.message);
    return { code: error.code, params: error.params };
  }
  assert.fail('expected a DexpiError');
};
// A small Proteus file, for the cases the official examples do not contain.
const proteus = (body) => new TextEncoder().encode(
  `<?xml version="1.0" encoding="UTF-8"?><PlantModel><PlantInformation Application="Dexpi" ApplicationVersion="1.3"/>${body}</PlantModel>`,
);
const attributes = (pairs) => `<GenericAttributes Set="DexpiAttributes">${Object.entries(pairs)
  .map(([name, value]) => `<GenericAttribute Name="${name}" Value="${value}"/>`).join('')}</GenericAttributes>`;
const segment = (id, items, from, to) => `<PipingNetworkSegment ID="${id}">${items}<Connection${from ? ` FromID="${from}"` : ''}${to ? ` ToID="${to}"` : ''}/></PipingNetworkSegment>`;
const system = (...segments) => `<PipingNetworkSystem ID="PNS-${segments.length}-${segments[0].length}">${segments.join('')}</PipingNetworkSystem>`;
const vessel = (id, tag, inner = '') => `<Equipment ID="${id}" ComponentClass="Vessel">${attributes({ TagNameAssignmentClass: tag })}<Nozzle ID="${id}-N1"/><Nozzle ID="${id}-N2"/>${inner}</Equipment>`;

test('C01 reference P&ID (DEXPI 1.3): drawing data and origin', () => {
  const plant = read(C01);
  assert.equal(plant.format, 'proteus');
  assert.deepEqual([plant.application, plant.applicationVersion, plant.schemaVersion], ['Dexpi', '1.3.1', '4.1.1']);
  assert.equal(plant.origin.system, 'P&ID Toolbox');
  assert.deepEqual(plant.drawing, { number: '123/A93', name: 'DEXPI example PID', title: 'DEXPI Example PID', revision: 'R2.2' });
});

test('C01: equipment with its project type, tag and chambers (the sides of decision 5)', () => {
  const plant = read(C01);
  assert.deepEqual(plant.equipment.map((e) => [e.tag, e.dexpiClass, e.type, e.chambers.map((c) => c.name)]), [
    ['H1007', 'PlateHeatExchanger', 'heat-exchanger', ['Chamber 1', 'Chamber 2']],
    ['H1008', 'TubularHeatExchanger', 'heat-exchanger', ['Chamber 1', 'Chamber 2']],
    ['P4711', 'CentrifugalPump', 'pump', [null]],
    ['P4712', 'ReciprocatingPump', 'pump', [null]],
    ['T4750', 'Tank', 'tank', ['Chamber 1', 'Chamber 2']],
  ]);
  // A line to the plate heat exchanger ends at the chamber of its nozzle.
  const link = plant.links.find((l) => l.segment === 'PipingNetworkSegment-2');
  assert.deepEqual(link.to, { ref: 'PlateHeatExchanger-1', nozzle: 'Nozzle-3', chamber: 'Chamber-1' });
  assert.deepEqual(plant.links.find((l) => l.segment === 'PipingNetworkSegment-20').to,
    { ref: 'PlateHeatExchanger-1', nozzle: 'Nozzle-13', chamber: 'Chamber-2' });
});

test('C01: valve types derived from DEXPI (decision of the user): actuated -> control with fail position, else manual', () => {
  const plant = read(C01);
  const derived = (ref) => ({ tag: byRef(plant.items, ref).tag, ...deriveValve(byRef(plant.items, ref)) });
  assert.deepEqual(derived('GlobeValve-1'), { tag: 'PV4712.02', type: 'control', body: 'globe', failPosition: 'FC' });
  assert.deepEqual(derived('GlobeValve-2'), { tag: 'HV4750.01', type: 'control', body: 'globe', failPosition: 'FC' });
  assert.deepEqual(derived('GlobeValve-3'), { tag: 'TV4750.03', type: 'control', body: 'globe', failPosition: 'FO' });
  for (const ref of ['BallValve-1', 'BallValve-2', 'BallValve-3', 'BallValve-4', 'BallValve-5']) {
    assert.deepEqual(derived(ref), { tag: null, type: 'manual', body: 'ball' }, ref);
  }
  assert.deepEqual(derived('ButterflyValve-1'), { tag: null, type: 'manual', body: 'butterfly' });
  assert.deepEqual(derived('SwingCheckValve-1'), { tag: null, type: 'check' });
  assert.deepEqual(derived('SpringLoadedGlobeSafetyValve-1'), { tag: 'SV 104.01', type: 'safety' });
});

test('C01: a piping component number (C1, C2, ...) is kept apart and never taken as a plant tag', () => {
  const plant = read(C01);
  const valve = byRef(plant.items, 'BallValve-3');
  assert.deepEqual([valve.tag, valve.number], [null, 'C5']);
  const numbers = plant.items.map((i) => i.number).filter(Boolean);
  assert.ok(numbers.length > new Set(numbers).size, 'the same number occurs on several lines');
});

test('C01: piping in flow order between the segment ends; a drain branch is taken over literally', () => {
  const plant = read(C01);
  const chain = (segments) => plant.links.filter((l) => segments.includes(l.segment))
    .map((l) => `${l.from?.nozzle ?? l.from?.ref} > ${l.to?.nozzle ?? l.to?.ref}`);
  // Tank T4750 N2 -> butterfly valve -> check valve -> reducer -> ball valve -> pump P4712.
  assert.deepEqual(chain(['PipingNetworkSegment-4', 'PipingNetworkSegment-5', 'PipingNetworkSegment-6']), [
    'Nozzle-6 > ButterflyValve-1', 'ButterflyValve-1 > SwingCheckValve-1', 'SwingCheckValve-1 > PipeReducer-1',
    'PipeReducer-1 > BallValve-1', 'BallValve-1 > Nozzle-7',
  ]);
  // Decision 2: tee, valve and blind flange stay what they are; the user turns them into a drain.
  assert.deepEqual(chain(['PipingNetworkSegment-13']), ['PipeTee-3 > BallValve-3', 'BallValve-3 > BlindFlange-1']);
  assert.deepEqual(['PipeTee-3', 'BallValve-3', 'BlindFlange-1'].map((r) => byRef(plant.items, r).kind), ['junction', 'valve', 'blind']);
  const line = plant.links.find((l) => l.segment === 'PipingNetworkSegment-6');
  assert.deepEqual([line.lineNumber, line.fluidCode, line.nominalSize], ['47124', 'MNc', 'DN 50']);
  assert.equal(byRef(plant.items, 'PipeReducer-1').kind, 'fitting');
  assert.deepEqual(plant.items.filter((i) => i.kind === 'terminal').map((i) => i.dexpiClass),
    ['FlowInPipeOffPageConnector', 'FlowOutPipeOffPageConnector']);
});

test('C01: instruments at their measuring point; a function without one is listed as not imported', () => {
  const plant = read(C01);
  assert.deepEqual(plant.instruments.map((i) => [i.tag, i.type, i.location]), [
    ['PI4712.01', 'PI', { ref: 'BlindFlange-1', kind: 'item' }],
    ['PICSA4712.02', 'PICSA', { ref: 'BlindFlange-2', kind: 'item' }],
    ['TICSA4750.03', 'TICSA', { ref: 'Tank-1', kind: 'equipment', nozzle: 'Nozzle-17' }],
  ]);
  const functions = notesOf(plant, 'I_DEXPI_NOT_IMPORTED_NAMED').find((n) => n.params.kind === 'instrumentFunctions');
  assert.deepEqual(functions.params, { kind: 'instrumentFunctions', count: 1, names: ['HS4750.01'] });
});

test('C01: what is not recognised is listed, never left out', () => {
  const plant = read(C01);
  assert.deepEqual(notesOf(plant, 'E_DEXPI_OPEN_END').map((n) => [n.refs[0], n.params]), [
    ['PipingNetworkSegment-20', { lineNumber: '47130', end: 'from', after: 'PlateHeatExchanger-1' }],
    ['PipingNetworkSegment-21', { lineNumber: '47131', end: 'to', after: 'PlateHeatExchanger-1' }],
    ['PipingNetworkSegment-22', { lineNumber: '47140', end: 'from', after: 'TubularHeatExchanger-1' }],
    ['PipingNetworkSegment-23', { lineNumber: '47141', end: 'to', after: 'GlobeValve-3' }],
  ]);
  // The tank has two chambers but the file does not say which one its nozzles belong to.
  assert.deepEqual(notesOf(plant, 'E_DEXPI_NOZZLE_CHAMBER_UNKNOWN').map((n) => n.params.nozzle).sort(), ['N1', 'N2', 'N5', 'N6']);
  assert.ok(notesOf(plant, 'E_DEXPI_NOZZLE_CHAMBER_UNKNOWN').every((n) => n.severity === 'error' && n.params.tag === 'T4750'));
  assert.deepEqual(notesOf(plant, 'I_DEXPI_NOT_IMPORTED').map((n) => n.params), [{ kind: 'graphics', count: 2 }, { kind: 'loops', count: 4 }]);
  assert.deepEqual(notesOf(plant, 'I_DEXPI_NOT_IMPORTED_NAMED').map((n) => n.params.kind), ['equipmentParts', 'instrumentFunctions']);
  assert.deepEqual(summarizeDexpi(plant).notes, {
    E_DEXPI_NOZZLE_CHAMBER_UNKNOWN: 4, E_DEXPI_OPEN_END: 4, I_DEXPI_NOT_IMPORTED: 2, I_DEXPI_NOT_IMPORTED_NAMED: 2,
  });
});

// Independent check on the raw XML, so the reader cannot hide what it skips.
function rawFacts(bytes) {
  const root = parseXml(decodeXml(bytes));
  const catalogue = new Set();
  for (const node of descendants(root)) if (node.name === 'ShapeCatalogue') for (const d of descendants(node)) catalogue.add(d);
  const live = [...descendants(root)].filter((n) => !catalogue.has(n));
  const segments = live.filter((n) => n.name === 'PipingNetworkSegment');
  const segmentItems = segments.flatMap((s) => s.children.filter((c) => ['PipingComponent', 'PipeOffPageConnector', 'PipeConnectorSymbol', 'PropertyBreak'].includes(c.name) && c.attributes.ID));
  const referencedValves = new Set();
  for (const node of live) {
    if (node.name === 'ActuatingSystem') {
      for (const a of descendants(node)) if (a.name === 'Association' && a.attributes.Type === 'refers to') referencedValves.add(a.attributes.ItemID);
    }
    if (node.name === 'PipingComponent' && node.children.some((c) => c.name === 'Association' && c.attributes.Type === 'is referenced by')) referencedValves.add(node.attributes.ID);
  }
  return { segments: segments.map((s) => s.attributes.ID), segmentItems: segmentItems.map((i) => i.attributes.ID), referencedValves };
}

test('every official DEXPI 1.x example: read, nothing dropped silently, deterministic', () => {
  const files = dexpiFixtures().filter((f) => !f.startsWith('2.0/'));
  assert.ok(files.length >= 45);
  for (const file of files) {
    const bytes = readFixture(file);
    const plant = readDexpi(bytes);
    const facts = rawFacts(bytes);
    const known = new Set([...plant.items.map((i) => i.ref), ...plant.equipment.map((e) => e.ref)]);
    const errorSegments = new Set(plant.notes.filter((n) => n.severity === 'error').flatMap((n) => n.refs));

    // Every segment gives at least one link; every item of a segment is an item of the plant.
    const linked = new Set(plant.links.map((l) => l.segment));
    for (const id of facts.segments) assert.ok(linked.has(id), `${file}: segment ${id} has no link`);
    for (const id of facts.segmentItems) assert.ok(known.has(id), `${file}: item ${id} missing`);
    for (const link of plant.links) {
      for (const end of [link.from, link.to]) {
        if (end === null) assert.ok(errorSegments.has(link.segment), `${file}: open end of ${link.segment} without error`);
        else assert.ok(known.has(end.ref), `${file}: link to unknown ${end.ref}`);
      }
    }
    // A valve with any sign of an actuator is never taken as a manual (isolating) valve.
    for (const item of plant.items) {
      if (item.kind === 'valve' && facts.referencedValves.has(item.ref)) assert.ok(item.actuator, `${file}: ${item.ref} actuated`);
    }
    // Every guess that was not made is reported.
    for (const item of plant.items.filter((i) => i.kind === 'unknown')) {
      assert.ok(plant.notes.some((n) => n.code === 'E_DEXPI_PIPING_CLASS_UNKNOWN' && n.refs[0] === item.ref), `${file}: ${item.ref}`);
    }
    for (const equipment of plant.equipment.filter((e) => e.kind === 'equipment' && e.type === null)) {
      const codes = ['W_DEXPI_EQUIPMENT_TYPE_OTHER', 'W_DEXPI_EQUIPMENT_CLASS_UNKNOWN'];
      assert.ok(plant.notes.some((n) => codes.includes(n.code) && n.refs[0] === equipment.ref), `${file}: ${equipment.ref}`);
    }
    assert.deepEqual(readDexpi(bytes), plant, `${file}: same file, same result`);
  }
});

test('vendor exports (DEXPI 1.2) of the same P&ID: each recognises pump and heat exchanger, differences are reported', () => {
  for (const file of dexpiFixtures('1.2/C04 ')) {
    const plant = read(file);
    const types = plant.equipment.map((e) => e.type);
    assert.ok(types.includes('pump') && types.includes('heat-exchanger'), file);
  }
  const comos = read('1.2/C04 DEXPI Example Pump Plate Heat Exchanger/C04V01-SAG.EX01.XML');
  assert.equal(comos.origin.system, 'Comos');
  assert.deepEqual(notesOf(comos, 'W_DEXPI_EQUIPMENT_CLASS_UNKNOWN').map((n) => n.params), [{ dexpiClass: 'Equipment', tag: '001' }]);
  const smartPlant = read('1.2/C04 DEXPI Example Pump Plate Heat Exchanger/C04V01-HEX.EX02.xml');
  assert.equal(byRef(smartPlant.equipment, 'SP70F8BA8209BA468FA5F8CF0799E2E752').dexpiClass, 'PlateAndShellHeatExchanger');
});

test('vendor class outside the specification (TightShutOffValve, COMOS): unknown, error, never guessed as isolating', () => {
  const plant = read('1.2/I02 Control/I02V01-SAG.EX01.xml');
  const item = byRef(plant.items, 'XMP_1');
  assert.deepEqual([item.dexpiClass, item.kind, item.tag], ['TightShutOffValve', 'unknown', 'B001']);
  assert.deepEqual(deriveValve(item), { type: 'unknown' });
  assert.deepEqual(notesOf(plant, 'E_DEXPI_PIPING_CLASS_UNKNOWN').map((n) => [n.severity, n.params]),
    [['error', { dexpiClass: 'TightShutOffValve', element: 'PipingComponent', tag: 'B001' }]]);
});

test('actuator as a part inside the valve (COMOS): actuated, so control and not isolating', () => {
  const plant = read('1.2/I12 Control/I12V01-SAG.EX01.xml');
  const valve = byRef(plant.items, 'XMP_1');
  assert.deepEqual(valve.actuator, { tag: null, failAction: null, source: 'part' });
  assert.deepEqual(deriveValve(valve), { type: 'control', body: 'globe' });
});

test('actuating function on a segment with two valves (AVEVA): both actuated, with a warning', () => {
  const plant = read('1.2/I02 Control/I02V01-AVV.EX01.xml');
  assert.deepEqual(plant.items.filter((i) => i.kind === 'valve').map((v) => [v.dexpiClass, v.actuator?.source]),
    [['GateValve', 'segment'], ['BallValve', 'actuatingSystem'], ['GateValve', 'segment']]);
  const valves = plant.items.filter((i) => i.actuator?.source === 'segment');
  assert.ok(valves.every((v) => deriveValve(v).type === 'control'));
  assert.deepEqual(notesOf(plant, 'W_DEXPI_ACTUATOR_UNCLEAR').map((n) => n.refs[0]).sort(), valves.map((v) => v.ref).sort());
});

test('pipe connected to an instrument function (AutoCAD P&ID): unknown reference, error; duplicate id: error', () => {
  const plant = read('1.2/I11 Measurement/I11V01_AUD.EX01I.xml');
  const unknown = notesOf(plant, 'E_DEXPI_UNKNOWN_REFERENCE');
  assert.ok(unknown.length > 0 && unknown.every((n) => n.params.target === 'ProcessInstrumentationFunction'));
  assert.deepEqual(notesOf(plant, 'E_DEXPI_DUPLICATE_ID').map((n) => n.refs), [['XMP_1111']]);
});

test('nozzle without equipment (COMOS): error', () => {
  const plant = read('1.2/E05 Pump With Nozzles And HeatExchanger With Nozzles/E05V01-SAG.EX01.XML');
  assert.deepEqual(notesOf(plant, 'E_DEXPI_NOZZLE_WITHOUT_EQUIPMENT').map((n) => n.refs[0]), ['XMP_132', 'XMP_135', 'XMP_138']);
});

test('a file that is not a DEXPI P&ID, or of another major version, is refused with the reason', () => {
  const model3 = '<Model name="x"><Import prefix="Core" source="https://data.dexpi.org/models/3.0.0/Core.xml"/></Model>';
  assert.deepEqual(refusal(() => readDexpi(new TextEncoder().encode(model3))), { code: 'dexpiVersion', params: { version: '3.0.0' } });
  assert.deepEqual(refusal(() => readDexpi(new TextEncoder().encode('<svg/>'))), { code: 'notDexpi', params: { root: 'svg' } });
  const broken = refusal(() => readDexpi(new TextEncoder().encode('<PlantModel>\n<Equipment>\n</PlantModel>')));
  assert.equal(broken.code, 'notXml');
  assert.equal(broken.params.reason, 'mismatchedTag');
  assert.deepEqual(broken.params.at, { line: 3, column: 1 });
});

test('other signs of an actuator also make a valve actuated (conservative)', () => {
  const valve = (id, inner = '') => `<PipingComponent ID="${id}" ComponentClass="BallValve">${inner}</PipingComponent>`;
  const plant = readDexpi(proteus(`${vessel('V-1', 'V-101')}${vessel('V-2', 'V-102')}${system(segment('S-1',
    valve('BV-1', '<Association Type="is referenced by" ItemID="REF-1"/>')
    + valve('BV-2') + valve('BV-3') + valve('BV-4'), 'V-1-N1', 'V-2-N1'))}
    <ActuatingSystem ID="AS-1">${attributes({ ActuatingSystemNumberAssignmentClass: 'XV-4' })}
      <ActuatingSystemComponent ID="CA-1" ComponentClass="ControlledActuator">${attributes({ FailActionSpecialization: 'FailRetainPosition' })}</ActuatingSystemComponent>
      <ActuatingSystemComponent ID="REF-4" ComponentClass="OperatedValveReference"><Association Type="refers to" ItemID="BV-4"/></ActuatingSystemComponent>
    </ActuatingSystem>
    <ProcessInstrumentationFunction ID="PIF-1"><ActuatingFunction ID="AF-1"><Association Type="is located in" ItemID="BV-3"/></ActuatingFunction></ProcessInstrumentationFunction>`));
  const source = (ref) => byRef(plant.items, ref).actuator?.source ?? null;
  assert.deepEqual(['BV-1', 'BV-2', 'BV-3', 'BV-4'].map(source), ['reference', null, 'actuatingFunction', 'actuatingSystem']);
  assert.deepEqual(deriveValve(byRef(plant.items, 'BV-4')), { type: 'control', body: 'ball', failPosition: 'FL' });
  assert.deepEqual(deriveValve(byRef(plant.items, 'BV-2')), { type: 'manual', body: 'ball' });
  assert.equal(byRef(plant.items, 'BV-4').tag, 'XV-4');
});

test('drives, equipment without a project type, unknown elements and empty segments are reported', () => {
  const plant = readDexpi(proteus(`
    ${vessel('V-1', 'V-101', '<Equipment ID="AG-1" ComponentClass="Agitator"/><Equipment ID="IN-1" ComponentClass="Mount"/>')}
    <Equipment ID="M-1" ComponentClass="AlternatingCurrentMotor">${attributes({ TagNameAssignmentClass: 'M-101' })}</Equipment>
    <Equipment ID="X-1" ComponentClass="Centrifuge">${attributes({ TagNameAssignmentClass: 'CF-1' })}</Equipment>
    <Equipment ID="X-2" ComponentClass="MagicBox"/>
    ${system(segment('S-1', '<Gadget ID="G-1"/><PipingComponent ComponentClass="BallValve"/>', 'V-1-N1', 'V-1-N2'), segment('S-2', '', null, null))}
    <Mystery/>`));
  assert.deepEqual(notesOf(plant, 'W_DEXPI_DRIVE').map((n) => [n.refs, n.params]),
    [[['M-1'], { dexpiClass: 'AlternatingCurrentMotor', tag: 'M-101' }]]);
  assert.deepEqual(notesOf(plant, 'W_DEXPI_DRIVEN_PART').map((n) => [n.refs, n.params]),
    [[['V-1', 'AG-1'], { dexpiClass: 'Agitator', tag: 'V-101' }]]);
  assert.deepEqual(notesOf(plant, 'W_DEXPI_EQUIPMENT_TYPE_OTHER').map((n) => n.params), [{ dexpiClass: 'Centrifuge', tag: 'CF-1' }]);
  assert.deepEqual(notesOf(plant, 'W_DEXPI_EQUIPMENT_CLASS_UNKNOWN').map((n) => n.params), [{ dexpiClass: 'MagicBox', tag: null }]);
  assert.deepEqual([byRef(plant.items, 'G-1').kind, byRef(plant.items, 'G-1').element], ['unknown', 'Gadget']);
  assert.deepEqual(notesOf(plant, 'E_DEXPI_OPEN_END').map((n) => [n.refs[0], n.params.end]), [['S-2', 'both']]);
  // An item without id keeps its place in the line under a reference of its own.
  const withoutId = notesOf(plant, 'I_DEXPI_ITEM_WITHOUT_ID');
  assert.deepEqual(withoutId.map((n) => [n.severity, n.params.dexpiClass]), [['info', 'BallValve']]);
  assert.equal(byRef(plant.items, withoutId[0].refs[0]).kind, 'valve');
  assert.deepEqual(plant.links.filter((l) => l.segment === 'S-1').map((l) => [l.from.ref, l.to.ref]),
    [['V-1', 'G-1'], ['G-1', withoutId[0].refs[0]], [withoutId[0].refs[0], 'V-1']]);
  const notImported = Object.fromEntries(notesOf(plant, 'I_DEXPI_NOT_IMPORTED_NAMED').map((n) => [n.params.kind, n.params]));
  assert.deepEqual(notImported.equipmentParts, { kind: 'equipmentParts', count: 1, names: ['Mount'] });
  assert.deepEqual(notImported.unknownElements, { kind: 'unknownElements', count: 1, names: ['Mystery'] });
});

test('recognition tables: every class has one meaning, and only valves with a closure member can become manual', () => {
  const tables = [VALVE_BODIES, CHECK_VALVE_CLASSES, SAFETY_VALVE_CLASSES, BLIND_TYPES, TEE_CLASSES, FITTING_CLASSES, OFF_PAGE_CLASSES];
  const seen = new Map();
  for (const [i, table] of tables.entries()) {
    for (const name of table.keys()) {
      assert.ok(!seen.has(name), `${name} in two tables`);
      seen.set(name, i);
    }
  }
  for (const name of DRIVE_CLASSES) assert.ok(!EQUIPMENT_TYPES.has(name), `${name} is equipment and drive`);
  for (const name of seen.keys()) {
    const item = { ...classifyPipingItem(name), actuator: null };
    if (['valve', 'check', 'safety'].includes(item.kind)) {
      assert.equal(deriveValve(item).type === 'manual', VALVE_BODIES.has(name), name);
    }
  }
  assert.equal(classifyPipingItem('FlameArrestor').kind, 'fitting');
  assert.equal(classifyPipingItem('ShutOffValve').kind, 'valve');
  assert.deepEqual(deriveValve({ kind: 'valve', body: 'gate', actuator: { failAction: 'FailSomehow' } }), { type: 'control', body: 'gate' });
});

test('import notes read as sentences in both languages', () => {
  const plant = read(C01);
  for (const language of ['nl', 'en']) {
    const t = createTranslator({ messages: messages[language], glossary, language });
    const texts = plant.notes.map((n) => formatIssue(n, { labels: {} }, t).message);
    for (const text of texts) assert.doesNotMatch(text, /\{\w+\}|undefined|\[object/, text);
    if (language === 'nl') {
      assert.ok(texts.includes('Leiding 47130 (DEXPI-segment PipingNetworkSegment-20) heeft een open einde aan het begin (na PlateHeatExchanger-1): in het DEXPI-bestand is daar niets aangesloten. Vul de aansluiting aan.'), texts.join('\n'));
      assert.ok(texts.includes('Niet overgenomen uit het DEXPI-bestand: instrumentfuncties zonder meetpunt (1): HS4750.01.'), texts.join('\n'));
      assert.ok(texts.includes('Niet overgenomen uit het DEXPI-bestand: regelkringen (4).'), texts.join('\n'));
    }
  }
});
