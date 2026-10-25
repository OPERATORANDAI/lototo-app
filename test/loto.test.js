import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvalState, canApprove, generateLoto } from '../src/core/loto.js';
import { renderLotoMarkdown } from '../src/core/loto-render.js';
import { inputHash } from '../src/core/hash.js';
import { createTranslator } from '../src/i18n/i18n.js';
import { glossary, loadExample, messages, schema } from './helpers/project.js';
import { BASE_EXPECTATIONS, VARIANT_BY_ID, VARIANTS } from './helpers/variants.js';

const AT = '2026-10-25T14:00:00Z';
const t = {
  nl: createTranslator({ messages: messages.nl, glossary, language: 'nl' }),
  en: createTranslator({ messages: messages.en, glossary, language: 'en' }),
};

async function lotoFor(variantId, target) {
  const project = loadExample();
  const variant = variantId ? VARIANT_BY_ID[variantId] : null;
  variant?.apply(project);
  return generateLoto(project, target ?? variant.target, schema, { generatedAt: AT });
}
const kinds = (loto) => loto.steps.map((s) => s.kind);
const tagTokens = (text) => new Set(text.match(/\b[A-Z]{1,4}(?:-[A-Z0-9]+)+\b/g));

test('base LOTO P-101: steps in the fixed order', async () => {
  const loto = await lotoFor(null, 'P-101');
  assert.equal(loto.status, 'CONCEPT');
  assert.equal(loto.usable, true);
  assert.deepEqual(loto.steps, [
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
    { kind: 'verifyNoStart', equipment: 'P-101', motor: true, electrical: true },
    { kind: 'verifyPressure', instruments: ['PI-101'] },
    { kind: 'keepOpen', exceptHeaderDrains: false },
  ]);
  assert.equal(loto.inputHash, await inputHash(loadExample()));
  assert.deepEqual(loto.layers.used, ['pid']);
});

test('base LOTO E-101 and V-101: no stop or energy steps for unpowered equipment', async () => {
  for (const target of ['E-101', 'V-101']) {
    const loto = await lotoFor(null, target);
    assert.ok(!kinds(loto).includes('stop'), target);
    assert.ok(!kinds(loto).includes('isolateEnergy'), target);
    assert.equal(kinds(loto).at(-2), 'verifyNoFlow', target);
  }
});

test('a LOTO with errors has no steps and shows NOT USABLE', async () => {
  const loto = await lotoFor('M21');
  assert.equal(loto.usable, false);
  assert.deepEqual(loto.steps, []);
  assert.equal(canApprove(loto), false);
  const text = renderLotoMarkdown(loto, t.nl);
  assert.match(text, /NIET BRUIKBAAR/);
  assert.doesNotMatch(text, /## Stappen/);
});

test('a refused LOTO has no isolation data at all', async () => {
  const loto = await lotoFor('M1');
  assert.equal(loto.refused, true);
  for (const key of ['isolationPoints', 'sections', 'steps', 'energySources']) assert.equal(loto[key], undefined, key);
  const text = renderLotoMarkdown(loto, t.nl);
  assert.match(text, /GEWEIGERD/);
  assert.doesNotMatch(text, /## Isolatiepunten/);
});

test('drain and vent errors of the PSV outlet section are grouped under the PSV error', async () => {
  const loto = await lotoFor('M30');
  const psv = loto.issueGroups.find((g) => g.main.code === 'E_PSV_OUTLET_NOT_ISOLATED');
  assert.deepEqual(psv.related.map((i) => `${i.code} ${i.refs}`), ['E_NO_DRAIN L-122', 'E_NO_VENT L-122']);
  assert.ok(!loto.issueGroups.some((g) => g.main.code === 'E_NO_DRAIN' || g.main.code === 'E_NO_VENT'));
});

test('section errors not caused by a path error stay on top level', async () => {
  const loto = await lotoFor('M30c');
  assert.deepEqual(loto.issueGroups.filter((g) => g.main.severity === 'error').map((g) => g.main.code), ['E_NO_DRAIN', 'E_NO_VENT']);
});

test('fail-open valve: isolate actuator air, then verify position, after closing and before locks and tags', async () => {
  const loto = await lotoFor('M31b');
  const k = kinds(loto);
  const i = k.indexOf('failOpenIsolate');
  assert.equal(k[i + 1], 'failOpenVerify');
  assert.equal(k[i + 2], 'lockAndTag');
  assert.ok(i > k.lastIndexOf('closeValve'));
  assert.ok(loto.steps.find((s) => s.kind === 'lockAndTag').sources.includes('ES-IA-102'), 'actuator air isolation is locked too');
  const air = loto.energySources.find((s) => s.id === 'ES-IA-102');
  assert.equal(air.purpose, 'fail-open-actuator');
  assert.ok(!loto.steps.some((s) => s.kind === 'isolateEnergy' && s.source === 'ES-IA-102'));
  const text = renderLotoMarkdown(loto, t.nl);
  assert.match(text, /Isoleer de actuatorlucht van HV-102: IA-102 \(pneumatisch\).*De klep gaat open \(FO\)\./);
  assert.match(text, /Controleer de klepstand van HV-102 ter plaatse \(spindel\/standaanwijzer\)/);
});

test('actuated valve as isolation point: close, secure mechanically, isolate actuator energy', async () => {
  const loto = await lotoFor('M17b');
  assert.ok(loto.steps.some((s) => s.kind === 'closeActuatedValve' && s.point === 'HV-102'));
  assert.equal(loto.energySources.find((s) => s.id === 'ES-IA-102').purpose, 'isolation-point-actuator');
  const text = renderLotoMarkdown(loto, t.nl);
  assert.match(text, /borg de klep mechanisch: Handwheel locked with chain and padlock\. Isoleer daarna de actuatorenergie: IA-102/);
});

test('locks and tags: one step after closing, covering every isolation point and isolation device', async () => {
  const loto = await lotoFor('M17b');
  const k = kinds(loto);
  assert.equal(k.filter((x) => x === 'lockAndTag').length, 1);
  assert.ok(k.indexOf('lockAndTag') > k.indexOf('closeActuatedValve'));
  assert.ok(k.indexOf('lockAndTag') < k.indexOf('vent'));
  assert.deepEqual(loto.steps.find((s) => s.kind === 'lockAndTag'), {
    kind: 'lockAndTag', points: ['HV-101', 'HV-102'], sources: ['ES-101', 'ES-IA-102'],
  });
  const text = renderLotoMarkdown(loto, t.nl);
  assert.match(text, /persoonlijk slot en een label aan op alle isolatiepunten en afschakelvoorzieningen: HV-101, HV-102, vermogensschakelaar MCC-1-3A \(M-101\), afsluiter IA-102-V1 \(IA-102\)\./);
  for (const key of ['step.isolateEnergy', 'step.closeValve', 'step.closeActuatedValve']) {
    assert.doesNotMatch(messages.nl[key], /slot|label|vergrendel/i, `${key} must not lock by itself`);
  }
});

test('zero energy verification after draining: start test and pressure at 0', async () => {
  const loto = await lotoFor(null, 'P-101');
  const k = kinds(loto);
  assert.ok(k.indexOf('verifyNoStart') > k.lastIndexOf('drain'));
  assert.equal(k[k.indexOf('verifyNoStart') + 1], 'verifyPressure');
  const text = renderLotoMarkdown(loto, t.nl);
  assert.match(text, /startproef P-101: start lokaal; de motor mag niet draaien\..*NEN 3140/);
  assert.match(text, /PI-101 moet 0 aangeven/);
});

test('drain to a closed header is closed and secured at the end, monitored via the atmospheric vent', async () => {
  const loto = await lotoFor('M15');
  assert.equal(loto.usable, true);
  assert.deepEqual(loto.steps.slice(-2), [
    { kind: 'closeHeaderDrain', section: 1, drain: 'DR-101', vents: ['VT-103'] },
    { kind: 'keepOpen', exceptHeaderDrains: true },
  ]);
  const text = renderLotoMarkdown(loto, t.nl);
  assert.match(text, /Sectie 1: sluit aftap DR-101 \(naar gesloten afvoersysteem\) na leeglopen en borg met slot en label; bewaak de drukloosheid via VT-103 naar atmosfeer\./);
  assert.match(text, /Houd de vents en de overige aftappen open/);
});

test('header drain monitored via an open end to atmosphere', async () => {
  const loto = await lotoFor('M40b');
  assert.match(renderLotoMarkdown(loto, t.nl), /bewaak de drukloosheid via open eind ATM-02 naar atmosfeer/);
});

test('overridden sections get the alternative method as step', async () => {
  const loto = await lotoFor('M16b');
  assert.deepEqual(
    loto.steps.filter((s) => s.kind.endsWith('Override')).map((s) => `${s.kind} ${s.section}`),
    ['ventOverride 1', 'ventOverride 2', 'drainOverride 1', 'drainOverride 2'],
  );
  assert.match(renderLotoMarkdown(loto, t.nl), /maak drukloos volgens de alternatieve methode: Vent via PI-101 connection \(vastgelegd door Demo Approver op 2026-10-01\)/);
});

test('open end to atmosphere is used as vent step', async () => {
  const loto = await lotoFor('M38');
  assert.ok(loto.steps.some((s) => s.kind === 'ventOpenEnd' && s.terminal === 'ATM-02'));
});

test('additional equipment is shown in its own section with path', async () => {
  const loto = await lotoFor('M3');
  assert.deepEqual(loto.additionalEquipment, [{ id: 'V-101', type: 'vessel', path: ['P-101', 'V-101'] }]);
  assert.match(renderLotoMarkdown(loto, t.nl), /## ⚠ Extra apparatuur binnen de isolatiegrens\n\n- \*\*V-101 \(vat\) — bereikt via P-101 → V-101\*\*/);
});

test('electric heater: stop, isolate and start attempt', async () => {
  const loto = await lotoFor('M39');
  assert.deepEqual(kinds(loto).filter((k) => ['stop', 'isolateEnergy', 'verifyNoStart'].includes(k)), ['stop', 'isolateEnergy', 'verifyNoStart']);
});

test('every base target and every variant renders in nl and en, with identical tags', async () => {
  const cases = [
    ...Object.keys(BASE_EXPECTATIONS).map((target) => [null, target]),
    ...VARIANTS.map((v) => [v.id, v.target]),
  ];
  for (const [variantId, target] of cases) {
    const loto = await lotoFor(variantId, target);
    const nl = renderLotoMarkdown(loto, t.nl);
    const en = renderLotoMarkdown(loto, t.en);
    assert.deepEqual(tagTokens(nl), tagTokens(en), `${variantId ?? 'base'} ${target}`);
    assert.ok(nl.includes('CONCEPT') && en.includes('DRAFT'), `${variantId ?? 'base'} ${target}`);
  }
});

test('generation is deterministic for a fixed timestamp', async () => {
  assert.deepEqual(await lotoFor(null, 'P-101'), await lotoFor(null, 'P-101'));
  assert.equal(renderLotoMarkdown(await lotoFor(null, 'P-101'), t.nl), renderLotoMarkdown(await lotoFor(null, 'P-101'), t.nl));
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
