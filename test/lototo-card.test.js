import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateLototo } from '../src/core/lototo.js';
import { ENERGY_ORDER, lototoCard, warningCount } from '../src/core/lototo-card.js';
import { SUPPORTED_LANGUAGES } from '../src/i18n/i18n.js';
import { loadExample, messages, schema } from './helpers/project.js';
import { BASE_EXPECTATIONS, VARIANT_BY_ID, VARIANTS } from './helpers/variants.js';

const AT = '2026-10-25T14:00:00Z';

async function cardFor(variantId, target, change) {
  const project = loadExample();
  const variant = variantId ? VARIANT_BY_ID[variantId] : null;
  variant?.apply(project);
  change?.(project);
  const doc = await generateLototo(project, target ?? variant.target, schema, { generatedAt: AT });
  return { doc, card: lototoCard(doc) };
}
const row = (card, kind, n = 0) => card.rows.filter((r) => r.kind === kind)[n];

test('valve types from DEXPI: a box of their own with one tick box per isolation valve, not among the other warnings', async () => {
  const { doc, card } = await cardFor('M45');
  assert.deepEqual(doc.dexpiValves, [
    { id: 'HV-101', type: 'manual', sourceType: 'BallValve' },
    { id: 'HV-102', type: 'manual', sourceType: 'BallValve' },
  ]);
  assert.deepEqual(card.dexpiValves, doc.dexpiValves);
  assert.ok(!card.warnings.some((g) => g.main.code === 'W_VALVE_TYPE_FROM_DEXPI'));
  const base = await cardFor(null, 'P-101');
  assert.equal(warningCount(card), warningCount(base.card) + 2, 'each valve is ticked off by the approver');
  assert.deepEqual(base.doc.dexpiValves, []);
});

test('base P-101: one row per step, in the order of the LOTOTO, with the position of each point', async () => {
  const { doc, card } = await cardFor(null, 'P-101');
  assert.equal(card.status, 'usable');
  assert.deepEqual(card.rows.map((r) => r.kind), doc.steps.map((s) => s.kind));
  assert.deepEqual(card.rows.map((r) => [r.number, r.tags.join(' '), r.position]), [
    [1, '', null],
    [2, 'P-101', 'off'],
    [3, 'ES-101', 'off'],
    [4, 'HV-101', 'closed'],
    [5, 'HV-102', 'closed'],
    [6, 'HV-101 HV-102 ES-101', 'locked'],
    [7, 'VT-103', 'open'],
    [8, 'VT-101', 'open'],
    [9, 'DR-101', 'open'],
    [10, 'DR-103', 'open'],
    [11, '', null],
    [12, 'VT-103 DR-101 VT-101 DR-103', 'open'],
  ]);
  assert.deepEqual(card.energies.map((e) => e.kind), ['electrical', 'pressure', 'temperature']);
  assert.equal(card.energies[1].sections, 2);
});

test('the lock number goes on the row of the point itself; the lock step refers to those rows', async () => {
  const { card } = await cardFor(null, 'P-101');
  assert.deepEqual(card.rows.filter((r) => r.locks.length > 0).map((r) => [r.number, r.locks]), [
    [3, ['ES-101']], [4, ['HV-101']], [5, ['HV-102']],
  ]);
  assert.deepEqual(row(card, 'lockAndTag').lockRows, [3, 4, 5]);
  assert.deepEqual(row(card, 'lockAndTag').locks, []);
});

test('actuated isolation valve: the valve and its actuator energy are locked on the same row', async () => {
  const { card } = await cardFor('M17b');
  const valve = row(card, 'closeActuatedValve');
  assert.deepEqual(valve.locks, ['HV-102', 'ES-IA-102']);
  assert.ok(row(card, 'lockAndTag').lockRows.includes(valve.number));
});

test('fail-open valve: the actuator air is locked on its own row, the position check has no lock', async () => {
  const { card } = await cardFor('M31b');
  const isolate = row(card, 'failOpenIsolate');
  assert.deepEqual([isolate.energy, isolate.position, isolate.locks], ['pneumatic', 'off', ['ES-IA-102']]);
  const verify = row(card, 'failOpenVerify');
  assert.deepEqual([verify.number, verify.position, verify.locks], [isolate.number + 1, 'open', []]);
  assert.ok(row(card, 'lockAndTag').lockRows.includes(isolate.number));
});

test('drain to a closed header: closed and locked on its own row, not kept open', async () => {
  const { card } = await cardFor('M15');
  const header = row(card, 'closeHeaderDrain');
  assert.deepEqual([header.tags, header.position, header.locks], [['DR-101'], 'closedLocked', ['DR-101']]);
  assert.ok(!row(card, 'keepOpen').tags.includes('DR-101'));
  assert.ok(row(card, 'keepOpen').tags.includes('VT-103'));
});

test('try-out: grouped by kind of energy without changing order or numbering', async () => {
  const { doc, card } = await cardFor(null, 'P-101', (project) => {
    project.energySources.push({
      id: 'ES-102', tag: 'HPU-101', kind: 'hydraulic', feeds: ['P-101'],
      isolationDevice: { type: 'valve', tag: 'HPU-101-V1', location: 'Hydraulic power unit' },
    });
  });
  const tryOut = row(card, 'tryOut');
  const step = doc.steps.findIndex((s) => s.kind === 'tryOut') + 1;
  assert.deepEqual(tryOut.groups.map((g) => [g.energy, g.checks.map((c) => `${c.number} ${c.check.check}`)]), [
    ['hydraulic', [`${step}.1 storedEnergy`]],
    ['electrical', [`${step}.2 startTest`, `${step}.3 controlsOff`, `${step}.4 voltageTest`]],
    ['pressure', [`${step}.5 pressure`, `${step}.6 pressure`]],
    ['temperature', [`${step}.7 cooled`]],
  ]);
  assert.deepEqual(card.energies.map((e) => e.kind), ['electrical', 'hydraulic', 'pressure', 'temperature']);
});

test('warnings get a tick box for the approver; the unchecked drawing number is one of them', async () => {
  const { card } = await cardFor('M41');
  assert.ok(card.warnings.some((g) => g.main.code === 'W_DRAWING_NUMBER_UNCHECKED'));
  assert.ok((await cardFor('M42')).card.warnings.some((g) => g.main.code === 'W_UNTAGGED_JUNCTION'));
  assert.ok(card.warnings.every((g) => g.main.severity === 'warning'));
  assert.equal(warningCount(card), card.warnings.length);
  assert.ok(card.infos.length > 0);
});

test('a LOTOTO with errors has no rows; a refused one has only its issues', async () => {
  const unusable = (await cardFor('M16')).card;
  assert.equal(unusable.status, 'unusable');
  assert.deepEqual(unusable.rows, []);
  assert.ok(unusable.errors.length > 0);
  assert.ok(unusable.energies.length > 0, 'the analysis still shows the kinds of energy');
  const refused = (await cardFor('M1')).card;
  assert.equal(refused.status, 'refused');
  assert.deepEqual([refused.rows, refused.energies], [[], []]);
  assert.ok(refused.errors.length > 0);
});

test('every base target and variant gives a card, with a text for every action, position and energy', async () => {
  const cases = [...Object.keys(BASE_EXPECTATIONS).map((target) => [null, target]), ...VARIANTS.map((v) => [v.id, v.target])];
  for (const [variant, target] of cases) {
    const { doc, card } = await cardFor(variant, target);
    assert.equal(card.rows.length, doc.usable ? doc.steps.length : 0, `${variant} ${target}`);
    for (const r of card.rows) {
      const action = r.kind === 'blind' ? `lototo.card.action.blind.${doc.isolationPoints.find((p) => p.id === r.tags[0]).type}` : `lototo.card.action.${r.kind}`;
      const keys = [action, r.position && `lototo.card.position.${r.position}`].filter(Boolean);
      for (const key of keys) {
        for (const language of SUPPORTED_LANGUAGES) assert.ok(messages[language][key], `${language}: ${key} (${variant})`);
      }
    }
    for (const e of card.energies) assert.ok([...ENERGY_ORDER, 'pressure', 'temperature'].includes(e.kind));
  }
});
