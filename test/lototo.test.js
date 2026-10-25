import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvalState, canApprove, generateLototo } from '../src/core/lototo.js';
import { renderLototoMarkdown } from '../src/core/lototo-render.js';
import { inputHash } from '../src/core/hash.js';
import { createTranslator } from '../src/i18n/i18n.js';
import { glossary, loadExample, messages, schema } from './helpers/project.js';
import { BASE_EXPECTATIONS, VARIANT_BY_ID, VARIANTS } from './helpers/variants.js';

const AT = '2026-10-25T14:00:00Z';
const t = {
  nl: createTranslator({ messages: messages.nl, glossary, language: 'nl' }),
  en: createTranslator({ messages: messages.en, glossary, language: 'en' }),
};

async function lototoFor(variantId, target) {
  const project = loadExample();
  const variant = variantId ? VARIANT_BY_ID[variantId] : null;
  variant?.apply(project);
  return generateLototo(project, target ?? variant.target, schema, { generatedAt: AT });
}
const kinds = (lototo) => lototo.steps.map((s) => s.kind);
const tagTokens = (text) => new Set(text.match(/\b[A-Z]{1,4}(?:-[A-Z0-9]+)+\b/g));

test('base LOTOTO P-101: steps in the fixed order', async () => {
  const lototo = await lototoFor(null, 'P-101');
  assert.equal(lototo.status, 'CONCEPT');
  assert.equal(lototo.usable, true);
  assert.deepEqual(lototo.steps, [
    { kind: 'notify' },
    { kind: 'stop', equipment: 'P-101' },
    { kind: 'isolateEnergy', source: 'ES-101' },
    { kind: 'closeValve', point: 'HV-101' },
    { kind: 'closeValve', point: 'HV-102' },
    { kind: 'lockAndTag', points: ['HV-101', 'HV-102'], sources: ['ES-101'] },
    { kind: 'vent', section: 1, vent: 'VT-103' },
    { kind: 'vent', section: 2, vent: 'VT-101' },
    { kind: 'drain', section: 1, drain: 'DR-101' },
    { kind: 'drain', section: 2, drain: 'DR-103' },
    {
      kind: 'tryOut',
      checks: [
        { energy: 'electrical', check: 'startTest', equipment: 'P-101', motor: true },
        { energy: 'electrical', check: 'controlsOff', equipment: 'P-101' },
        { energy: 'electrical', check: 'voltageTest', equipment: 'P-101' },
        { energy: 'pressure', check: 'pressure', section: 1, gauges: ['PI-101'], vents: ['VT-103'], openEnds: [], ventOverrides: [] },
        { energy: 'pressure', check: 'pressure', section: 2, gauges: [], vents: ['VT-101'], openEnds: [], ventOverrides: [] },
        { energy: 'temperature', check: 'cooled', equipment: ['P-101'] },
      ],
    },
    { kind: 'keepOpen', exceptHeaderDrains: false },
  ]);
  assert.equal(lototo.inputHash, await inputHash(loadExample()));
  assert.deepEqual(lototo.layers.used, ['pid']);
});

test('base LOTOTO E-101 and V-101: no stop or energy steps for unpowered equipment', async () => {
  for (const target of ['E-101', 'V-101']) {
    const lototo = await lototoFor(null, target);
    assert.ok(!kinds(lototo).includes('stop'), target);
    assert.ok(!kinds(lototo).includes('isolateEnergy'), target);
    const tryOut = lototo.steps.find((s) => s.kind === 'tryOut');
    assert.deepEqual(tryOut.checks.map((c) => c.energy).filter((e) => e !== 'pressure'), ['temperature'], target);
  }
});

test('a LOTOTO with errors has no steps and shows NOT USABLE', async () => {
  const lototo = await lototoFor('M21');
  assert.equal(lototo.usable, false);
  assert.deepEqual(lototo.steps, []);
  assert.equal(canApprove(lototo), false);
  const text = renderLototoMarkdown(lototo, t.nl);
  assert.match(text, /NIET BRUIKBAAR/);
  assert.doesNotMatch(text, /## Stappen/);
});

test('a refused LOTOTO has no isolation data at all', async () => {
  const lototo = await lototoFor('M1');
  assert.equal(lototo.refused, true);
  for (const key of ['isolationPoints', 'sections', 'steps', 'energySources']) assert.equal(lototo[key], undefined, key);
  const text = renderLototoMarkdown(lototo, t.nl);
  assert.match(text, /GEWEIGERD/);
  assert.doesNotMatch(text, /## Isolatiepunten/);
});

test('drain and vent errors of the PSV outlet section are grouped under the PSV error', async () => {
  const lototo = await lototoFor('M30');
  const psv = lototo.issueGroups.find((g) => g.main.code === 'E_PSV_OUTLET_NOT_ISOLATED');
  assert.deepEqual(psv.related.map((i) => `${i.code} ${i.refs}`), ['E_NO_DRAIN L-122', 'E_NO_VENT L-122']);
  assert.ok(!lototo.issueGroups.some((g) => g.main.code === 'E_NO_DRAIN' || g.main.code === 'E_NO_VENT'));
});

test('section errors not caused by a path error stay on top level', async () => {
  const lototo = await lototoFor('M30c');
  assert.deepEqual(lototo.issueGroups.filter((g) => g.main.severity === 'error').map((g) => g.main.code), ['E_NO_DRAIN', 'E_NO_VENT']);
});

test('fail-open valve: isolate actuator air, then verify position, after closing and before locks and tags', async () => {
  const lototo = await lototoFor('M31b');
  const k = kinds(lototo);
  const i = k.indexOf('failOpenIsolate');
  assert.equal(k[i + 1], 'failOpenVerify');
  assert.equal(k[i + 2], 'lockAndTag');
  assert.ok(i > k.lastIndexOf('closeValve'));
  assert.ok(lototo.steps.find((s) => s.kind === 'lockAndTag').sources.includes('ES-IA-102'), 'actuator air isolation is locked too');
  const air = lototo.energySources.find((s) => s.id === 'ES-IA-102');
  assert.equal(air.purpose, 'fail-open-actuator');
  assert.ok(!lototo.steps.some((s) => s.kind === 'isolateEnergy' && s.source === 'ES-IA-102'));
  const text = renderLototoMarkdown(lototo, t.nl);
  assert.match(text, /Isoleer de actuatorlucht van HV-102: IA-102 \(pneumatisch\).*De klep gaat open \(FO\)\./);
  assert.match(text, /Controleer de klepstand van HV-102 ter plaatse \(spindel\/standaanwijzer\)/);
});

test('actuated valve as isolation point: close, secure mechanically, isolate actuator energy', async () => {
  const lototo = await lototoFor('M17b');
  assert.ok(lototo.steps.some((s) => s.kind === 'closeActuatedValve' && s.point === 'HV-102'));
  assert.equal(lototo.energySources.find((s) => s.id === 'ES-IA-102').purpose, 'isolation-point-actuator');
  const text = renderLototoMarkdown(lototo, t.nl);
  assert.match(text, /borg de klep mechanisch: Handwheel locked with chain and padlock\. Isoleer daarna de actuatorenergie: IA-102/);
});

test('locks and tags: one step after closing, covering every isolation point and isolation device', async () => {
  const lototo = await lototoFor('M17b');
  const k = kinds(lototo);
  assert.equal(k.filter((x) => x === 'lockAndTag').length, 1);
  assert.ok(k.indexOf('lockAndTag') > k.indexOf('closeActuatedValve'));
  assert.ok(k.indexOf('lockAndTag') < k.indexOf('vent'));
  assert.deepEqual(lototo.steps.find((s) => s.kind === 'lockAndTag'), {
    kind: 'lockAndTag', points: ['HV-101', 'HV-102'], sources: ['ES-101', 'ES-IA-102'],
  });
  const text = renderLototoMarkdown(lototo, t.nl);
  assert.match(text, /persoonlijk slot en een label aan op alle isolatiepunten en afschakelvoorzieningen: HV-101, HV-102, vermogensschakelaar MCC-1-3A \(M-101\), afsluiter IA-102-V1 \(IA-102\)\./);
  for (const key of ['step.isolateEnergy', 'step.closeValve', 'step.closeActuatedValve']) {
    assert.doesNotMatch(messages.nl[key], /slot|label|vergrendel/i, `${key} must not lock by itself`);
  }
});

test('Try Out: one mandatory step after draining, signed off per check', async () => {
  const lototo = await lototoFor(null, 'P-101');
  const k = kinds(lototo);
  assert.equal(k.filter((x) => x === 'tryOut').length, 1);
  assert.ok(k.indexOf('tryOut') > k.lastIndexOf('drain'));
  assert.ok(k.indexOf('tryOut') < k.indexOf('keepOpen'));
  const text = renderLototoMarkdown(lototo, t.nl);
  assert.match(text, /^# Concept-LOTOTO P-101\n_Lock Out, Tag Out, Try Out_$/m);
  assert.match(text, /11\. \*\*Try-out \(verplicht\): voer elke controle uit en teken af met naam en datum\./);
  assert.match(text, /\| Nr\. \| Energiesoort \| Controle \| Naam \| Datum \|/);
  // Every check row has empty name and date cells to sign off.
  const rows = text.split('\n').filter((l) => /^\| 11\.\d+ \|/.test(l));
  assert.equal(rows.length, 6);
  for (const row of rows) assert.match(row, /\|   \|   \|$/);
});

test('Try Out electrical: start test, directly followed by control switch back to 0/off, then NEN 3140 if in doubt', async () => {
  const text = renderLototoMarkdown(await lototoFor(null, 'P-101'), t.nl);
  assert.match(text, /\| 11\.1 \| elektrisch \| Startproef P-101: start lokaal; de motor mag niet draaien\. \|/);
  assert.match(text, /\| 11\.2 \| elektrisch \| Bedieningsschakelaar van P-101 terug op 0\/uit\. \|/);
  assert.match(text, /\| 11\.3 \| elektrisch \| Bij twijfel: spanningsloosheidsmeting van P-101 door een bevoegd persoon \(NEN 3140\)\./);
});

test('Try Out pressure: per section, gauge at 0 and vent open without discharge', async () => {
  const text = renderLototoMarkdown(await lototoFor(null, 'P-101'), t.nl);
  assert.match(text, /\| druk \| Sectie 1: drukmeter PI-101 op 0; VT-103 open zonder uitstroming\. \|/);
  assert.match(text, /\| druk \| Sectie 2: VT-101 open zonder uitstroming\. ⚠ Geen drukmeter in deze sectie: controleer dat de vent niet verstopt is; geen uitstroming bewijst niet dat het systeem drukloos is\. \|/);
  assert.doesNotMatch(text.split('\n').find((l) => l.includes('Sectie 1: drukmeter')), /verstopt/, 'only sections without a gauge get the warning');
});

test('Try Out temperature: every equipment inside the envelope cooled down', async () => {
  const lototo = await lototoFor('M3');
  const cooled = lototo.steps.find((s) => s.kind === 'tryOut').checks.find((c) => c.check === 'cooled');
  assert.deepEqual(cooled.equipment, ['P-101', 'V-101']);
  assert.match(renderLototoMarkdown(lototo, t.nl), /\| temperatuur \| Afgekoeld: P-101, V-101 en de leidingen binnen de grens zijn afgekoeld/);
});

test('Try Out pressure uses open ends and alternative vent methods where there is no vent', async () => {
  const openEnd = renderLototoMarkdown(await lototoFor('M38'), t.nl);
  assert.match(openEnd, /Sectie 1: drukmeter PI-101 op 0; open eind ATM-02 open zonder uitstroming\./);
  const override = renderLototoMarkdown(await lototoFor('M16b'), t.nl);
  assert.match(override, /Sectie 1: drukmeter PI-101 op 0; alternatieve methode: Vent via PI-101 connection open zonder uitstroming\./);
});

test('drain to a closed header is closed and secured at the end, monitored via the atmospheric vent', async () => {
  const lototo = await lototoFor('M15');
  assert.equal(lototo.usable, true);
  assert.deepEqual(lototo.steps.slice(-2), [
    { kind: 'closeHeaderDrain', section: 1, drain: 'DR-101', vents: ['VT-103'] },
    { kind: 'keepOpen', exceptHeaderDrains: true },
  ]);
  const text = renderLototoMarkdown(lototo, t.nl);
  assert.match(text, /Sectie 1: sluit aftap DR-101 \(naar gesloten afvoersysteem\) na leeglopen en borg met slot en label; bewaak de drukloosheid via VT-103 naar atmosfeer\./);
  assert.match(text, /Houd de vents en de overige aftappen open/);
});

test('header drain monitored via an open end to atmosphere', async () => {
  const lototo = await lototoFor('M40b');
  assert.match(renderLototoMarkdown(lototo, t.nl), /bewaak de drukloosheid via open eind ATM-02 naar atmosfeer/);
});

test('overridden sections get the alternative method as step', async () => {
  const lototo = await lototoFor('M16b');
  assert.deepEqual(
    lototo.steps.filter((s) => s.kind.endsWith('Override')).map((s) => `${s.kind} ${s.section}`),
    ['ventOverride 1', 'ventOverride 2', 'drainOverride 1', 'drainOverride 2'],
  );
  assert.match(renderLototoMarkdown(lototo, t.nl), /maak drukloos volgens de alternatieve methode: Vent via PI-101 connection \(vastgelegd door Demo Approver op 2026-10-01\)/);
});

test('open end to atmosphere is used as vent step', async () => {
  const lototo = await lototoFor('M38');
  assert.ok(lototo.steps.some((s) => s.kind === 'ventOpenEnd' && s.terminal === 'ATM-02'));
});

test('additional equipment is shown in its own section with path', async () => {
  const lototo = await lototoFor('M3');
  assert.deepEqual(lototo.additionalEquipment, [{ id: 'V-101', type: 'vessel', path: ['P-101', 'V-101'] }]);
  assert.match(renderLototoMarkdown(lototo, t.nl), /## ⚠ Extra apparatuur binnen de isolatiegrens\n\n- \*\*V-101 \(vat\) — bereikt via P-101 → V-101\*\*/);
});

test('electric heater: stop, isolate, and a switch-on test instead of a motor start test', async () => {
  const lototo = await lototoFor('M39');
  assert.deepEqual(kinds(lototo).filter((k) => ['stop', 'isolateEnergy', 'tryOut'].includes(k)), ['stop', 'isolateEnergy', 'tryOut']);
  const checks = lototo.steps.find((s) => s.kind === 'tryOut').checks.filter((c) => c.energy === 'electrical');
  assert.deepEqual(checks.map((c) => c.check), ['startTest', 'controlsOff', 'voltageTest']);
  assert.match(renderLototoMarkdown(lototo, t.nl), /Inschakelproef H-201: schakel lokaal in; het apparaat mag niet in bedrijf komen\./);
});

test('pneumatically driven equipment: start test and controls off, no NEN 3140 check', async () => {
  const project = loadExample();
  const motor = project.energySources.find((s) => s.id === 'ES-101');
  motor.kind = 'pneumatic';
  motor.isolationDevice = { type: 'valve', tag: 'IA-101-V1', location: 'Air header' };
  const lototo = await generateLototo(project, 'P-101', schema, { generatedAt: AT });
  const checks = lototo.steps.find((s) => s.kind === 'tryOut').checks.filter((c) => c.equipment === 'P-101' && c.check !== 'cooled');
  assert.deepEqual(checks.map((c) => `${c.energy} ${c.check}`), ['pneumatic storedEnergy', 'pneumatic startTest', 'pneumatic controlsOff']);
  assert.match(renderLototoMarkdown(lototo, t.nl), /\| 11\.1 \| pneumatisch \| Opgeslagen energie van P-101 drukloos maken \(accumulator, luchtbuffervat\) vóór de startproef\. \|/);
});

test('electrically driven equipment with a hydraulic system: release stored energy before the start test', async () => {
  const project = loadExample();
  project.energySources.push({
    id: 'ES-102', tag: 'HPU-101', kind: 'hydraulic', feeds: ['P-101'],
    isolationDevice: { type: 'valve', tag: 'HPU-101-V1', location: 'Hydraulic power unit' },
  });
  const lototo = await generateLototo(project, 'P-101', schema, { generatedAt: AT });
  const checks = lototo.steps.find((s) => s.kind === 'tryOut').checks.filter((c) => c.equipment === 'P-101' && c.check !== 'cooled');
  assert.deepEqual(checks.map((c) => `${c.energy} ${c.check}`), [
    'hydraulic storedEnergy', 'electrical startTest', 'electrical controlsOff', 'electrical voltageTest',
  ]);
});

test('keep open: the reason names a passing isolation valve, visible leakage and pressure build-up', async () => {
  const text = renderLototoMarkdown(await lototoFor(null, 'P-101'), t.nl);
  assert.match(text, /Houd de vents en aftappen open zolang er gewerkt wordt\. Reden: een isolatieklep kan doorslaan; een open aftap\/vent maakt lekkage zichtbaar en voorkomt drukopbouw/);
});

test('every base target and every variant renders in nl and en, with identical tags', async () => {
  const cases = [
    ...Object.keys(BASE_EXPECTATIONS).map((target) => [null, target]),
    ...VARIANTS.map((v) => [v.id, v.target]),
  ];
  for (const [variantId, target] of cases) {
    const lototo = await lototoFor(variantId, target);
    const nl = renderLototoMarkdown(lototo, t.nl);
    const en = renderLototoMarkdown(lototo, t.en);
    assert.deepEqual(tagTokens(nl), tagTokens(en), `${variantId ?? 'base'} ${target}`);
    assert.ok(nl.includes('CONCEPT') && en.includes('DRAFT'), `${variantId ?? 'base'} ${target}`);
  }
});

test('generation is deterministic for a fixed timestamp', async () => {
  assert.deepEqual(await lototoFor(null, 'P-101'), await lototoFor(null, 'P-101'));
  assert.equal(renderLototoMarkdown(await lototoFor(null, 'P-101'), t.nl), renderLototoMarkdown(await lototoFor(null, 'P-101'), t.nl));
});

test('approval is valid only for the exact input it was given on', async () => {
  const hash = await inputHash(loadExample());
  const approved = { status: 'approved', inputHash: hash, approval: { by: 'b', on: '2026-10-25' } };
  assert.equal(approvalState(approved, hash), 'approved');
  assert.equal(approvalState(approved, 'sha256:other'), 'approval-void');
  assert.equal(approvalState({ ...approved, approval: undefined }, hash), 'concept');
  assert.equal(approvalState({ ...approved, status: 'concept' }, hash), 'concept');
  assert.equal(approvalState(undefined, hash), 'concept');
});
