// An instrument whose measuring point in DEXPI is only a piping segment (CLAUDE.md step 7c, point 7;
// decision of the user 2026-11-30). With a valve or blind in that segment, the instrument may sit
// on either side of it: it is marked as moved, so every LOTOTO asks to check the side on site (a
// pressure gauge on the wrong side reads 0 bar while the other section is still under pressure).
// Without a valve or blind in the segment the line is unambiguous and nothing is marked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDexpiImport } from '../src/core/dexpi-import.js';
import { confirmPlacement, emptyProject } from '../src/core/edit.js';
import { generateIsolation } from '../src/core/isolation.js';
import { schema } from './helpers/project.js';

const encode = (text) => new TextEncoder().encode(text);
const importBytes = async (bytes) => (await prepareDexpiImport(emptyProject('x'), 'x.xml', bytes)).project;

// ---------- DEXPI 1.x (Proteus): tank T1 - segment SEG1 - tank T2 ----------
const attrs = (pairs) => `<GenericAttributes Set="DexpiAttributes">${Object.entries(pairs).map(([n, v]) => `<GenericAttribute Name="${n}" Value="${v}"/>`).join('')}</GenericAttributes>`;
const tank1x = (id) => `<Equipment ID="${id}" ComponentClass="Tank">${attrs({ TagNameAssignmentClass: id })}<Nozzle ID="${id}-N1"/></Equipment>`;
const component1x = (id, cls, tag) => `<PipingComponent ID="${id}" ComponentClass="${cls}">${tag ? attrs({ PositionNumberAssignmentClass: tag }) : ''}</PipingComponent>`;
const gauge1x = (at) => `<ProcessInstrumentationFunction ID="F1">${attrs({ ProcessInstrumentationFunctionCategoryAssignmentClass: 'P', ProcessInstrumentationFunctionsAssignmentClass: 'I', ProcessInstrumentationFunctionNumberAssignmentClass: '1' })}<ProcessSignalGeneratingFunction ID="F1-g"><Association Type="is located in" ItemID="${at}"/></ProcessSignalGeneratingFunction></ProcessInstrumentationFunction>`;
const proteus = (items) => encode(`<?xml version="1.0" encoding="UTF-8"?><PlantModel><PlantInformation Application="Dexpi" ApplicationVersion="1.3"/><MetaData>${attrs({ DrawingNumberAssignmentClass: 'D-1' })}</MetaData>${tank1x('T1')}${tank1x('T2')}<PipingNetworkSystem ID="PNS1">${attrs({ LineNumberAssignmentClass: '100' })}<PipingNetworkSegment ID="SEG1">${items}<Connection FromID="T1-N1" ToID="T2-N1"/></PipingNetworkSegment></PipingNetworkSystem>${gauge1x('SEG1')}</PlantModel>`);

// ---------- DEXPI 2.0 (Model): the same P&ID ----------
const obj = (type, id, ...body) => `<Object type="${type}"${id ? ` id="${id}"` : ''}>${body.join('')}</Object>`;
const comp = (property, ...objects) => `<Components property="${property}">${objects.join('')}</Components>`;
const str = (property, value) => `<Data property="${property}"><String>${value}</String></Data>`;
const ref = (property, id) => `<References property="${property}" objects="#${id}"/>`;
const nodes = (...ids) => comp('Nodes', ...ids.map((i) => obj('Plant/Piping.PipingNode', i)));
const pipe = (from, fromNode, to, toNode) => obj('Plant/Piping.Pipe', null, ref('SourceItem', from), ref('SourceNode', fromNode), ref('TargetItem', to), ref('TargetNode', toNode));
const tank2 = (id) => obj('Plant/ProcessEquipment.Tank', id, str('TagName', id), comp('Nozzles', obj('Plant/ProcessEquipment.ProcessNozzle', `${id}-N1`, nodes(`${id}-P`))));
function model(items, connections) {
  const gauge = obj('Plant/Instrumentation.ProcessInstrumentationFunction', 'F1', str('ProcessInstrumentationFunctionCategory', 'P'),
    str('ProcessInstrumentationFunctions', 'I'), str('ProcessInstrumentationFunctionNumber', '1'),
    comp('ProcessSignalGeneratingFunctions', obj('Plant/Instrumentation.ProcessSignalGeneratingFunction', 'F1-g', ref('SensingLocation', 'SEG1'))));
  return encode(`<Model name="t"><Import prefix="Plant" source="https://data.dexpi.org/models/2.0.1/Plant.xml"/>${obj('Core/EngineeringModel', null,
    comp('ConceptualModel', obj('Plant/PlantModel', 'PM', comp('MetaData', obj('Plant/Diagram.PlantMetaData', 'M', str('DrawingNumber', 'D-1'))),
      comp('TaggedPlantItems', tank2('T1'), tank2('T2')),
      comp('PipingNetworkSystems', obj('Plant/Piping.PipingNetworkSystem', 'PNS1', str('LineNumber', '100'),
        comp('Segments', obj('Plant/Piping.PipingNetworkSegment', 'SEG1', comp('Items', items), comp('Connections', connections))))),
      comp('ProcessInstrumentationFunctions', gauge))))}</Model>`);
}
const valve2 = (id, cls, tag) => obj(`Plant/Piping.${cls}`, id, str('PositionNumber', tag), nodes(`${id}a`, `${id}b`));

test('DEXPI 1.x: a gauge on a segment with a valve in it is placed on the first line and marked as moved', async () => {
  const project = await importBytes(proteus(component1x('V1', 'BallValve', 'HV-1')));
  assert.deepEqual(project.lines.map((l) => [l.id, l.from, l.to]), [['100', 'T1', 'HV-1'], ['100-2', 'HV-1', 'T2']]);
  assert.deepEqual(project.instruments.map((i) => [i.tag, i.attachedTo, i.placedFromDexpi]),
    [['PI1', '100', { from: 'HV-1', sourceType: 'PipingNetworkSegment' }]]);
});

test('DEXPI 1.x: a check valve or a blind in the segment counts too; a tee alone does not', async () => {
  const check = await importBytes(proteus(component1x('V1', 'SwingCheckValve', 'NRV-1')));
  assert.equal(check.instruments[0].placedFromDexpi.from, 'NRV-1');
  const tee = await importBytes(proteus(component1x('T', 'PipeTee')));
  assert.equal(tee.instruments[0].placedFromDexpi, undefined, 'a tee does not separate sections');
});

test('DEXPI 1.x: a gauge on a segment without a valve or blind stays as it was: one line, not marked', async () => {
  const project = await importBytes(proteus(''));
  assert.deepEqual(project.instruments.map((i) => [i.tag, i.attachedTo, i.placedFromDexpi]), [['PI1', '100', undefined]]);
});

test('DEXPI 2.0: the same rule for a gauge whose measuring point is the segment', async () => {
  const withValve = await importBytes(model(valve2('V1', 'BallValve', 'HV-1'), pipe('T1-N1', 'T1-P', 'V1', 'V1a') + pipe('V1', 'V1b', 'T2-N1', 'T2-P')));
  assert.deepEqual(withValve.instruments[0].placedFromDexpi, { from: 'HV-1', sourceType: 'PipingNetworkSegment' });
  const withBlind = await importBytes(model(obj('Plant/Piping.BlindFlange', 'B1', str('PositionNumber', 'BF-1'), nodes('B1a')), pipe('T1-N1', 'T1-P', 'B1', 'B1a')));
  assert.equal(withBlind.instruments[0].placedFromDexpi.from, 'BF-1');
  const plain = await importBytes(model('', pipe('T1-N1', 'T1-P', 'T2-N1', 'T2-P')));
  assert.equal(plain.instruments[0].placedFromDexpi, undefined);
});

test('the marked gauge gives the warning in the LOTOTO, and confirming it ends the warning (same button)', async () => {
  const project = await importBytes(proteus(component1x('V1', 'BallValve', 'HV-1')));
  Object.assign(project.drawings[0], { revision: 'A', revisionDate: '2026-10-01', asBuiltVerifiedBy: 'A', asBuiltVerifiedOn: '2026-10-20' });
  delete project.drawings[0].numberFromFileName;
  const moved = (p) => generateIsolation(p, 'T1', schema).issues.filter((i) => i.code === 'W_INSTRUMENT_MOVED_FROM_DEXPI').map((i) => [i.refs, i.params]);
  assert.deepEqual(moved(project), [[['PI1'], { from: 'HV-1', line: '100' }]]);
  assert.deepEqual(moved(confirmPlacement(project, 'PI1')), []);
});
