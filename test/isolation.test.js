import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { generateIsolation } from '../src/core/isolation.js';
import { errorCodes, loadExample, schema } from './helpers/project.js';
import { BASE_EXPECTATIONS, VARIANTS } from './helpers/variants.js';

const run = (project, target) => generateIsolation(project, target, schema);
const ofSeverity = (result, severity) => result.issues.filter((i) => i.severity === severity);
const pointRefs = (result) => result.isolationPoints.map((p) => p.ref);
const show = (result) => JSON.stringify(result.issues, null, 1);

function matches(actual, expected) {
  return (
    actual.code === expected.code &&
    isDeepStrictEqual(actual.refs, expected.refs) &&
    (expected.path === undefined || isDeepStrictEqual(actual.params?.path, expected.path)) &&
    (expected.section === undefined || actual.params?.section === expected.section) &&
    (expected.params === undefined || isDeepStrictEqual(actual.params, expected.params))
  );
}

function assertContains(actualIssues, expectedIssues, label) {
  for (const expected of expectedIssues ?? []) {
    assert.ok(actualIssues.some((a) => matches(a, expected)), `${label}: missing ${JSON.stringify(expected)}`);
  }
}

function assertExactErrors(result, expectedErrors) {
  const actual = ofSeverity(result, 'error');
  assert.equal(actual.length, expectedErrors.length, `error count\n${show(result)}`);
  assertContains(actual, expectedErrors, 'errors');
}

// ---------- Base unit ----------

for (const [target, expected] of Object.entries(BASE_EXPECTATIONS)) {
  test(`base unit, LOTOTO ${target}`, () => {
    const result = run(loadExample(), target);
    assert.equal(result.refused, false);
    assert.equal(result.status, 'CONCEPT');
    assert.equal(result.ok, expected.ok, show(result));
    assert.deepEqual(pointRefs(result), expected.points);
    assert.deepEqual(result.envelope.nodes, expected.envelopeNodes);
    assert.deepEqual(result.envelope.lines, expected.envelopeLines);
    assert.deepEqual(result.sections.map((s) => s.members), expected.sections);
    assert.deepEqual(result.drains, expected.drains);
    assert.deepEqual(result.vents, expected.vents);
    assert.deepEqual(result.instruments, expected.instruments);
    assert.deepEqual(result.energySources, expected.energySources);
    assertExactErrors(result, expected.errors);
    const warnings = ofSeverity(result, 'warning');
    assert.equal(warnings.length, expected.warnings.length, show(result));
    assertContains(warnings, expected.warnings, 'warnings');
    assert.deepEqual(result.additionalEquipment, []);
  });
}

test('base LOTOTO P-101: sections with their own drain and vent', () => {
  const { sections } = run(loadExample(), 'P-101');
  assert.deepEqual(sections, [
    { members: ['L-103', 'L-104', 'P-101'], drains: ['DR-101'], vents: ['VT-103'], openEnds: [] },
    { members: ['L-105'], drains: ['DR-103'], vents: ['VT-101'], openEnds: [] },
  ]);
});

test('base LOTOTO E-101: each side is its own section', () => {
  const { sections } = run(loadExample(), 'E-101');
  assert.deepEqual(sections, [
    { members: ['E-101#cooling-water', 'L-110', 'L-111'], drains: ['DR-104'], vents: ['VT-104'], openEnds: [] },
    { members: ['E-101#process', 'L-106', 'L-107'], drains: ['DR-102'], vents: ['VT-102'], openEnds: [] },
  ]);
});

test('base LOTOTO P-101: isolation points, infos and drawing data', () => {
  const result = run(loadExample(), 'P-101');
  assert.deepEqual(result.isolationPoints, [
    { ref: 'HV-101', kind: 'valve', action: 'close-lock-tag', via: ['L-103'] },
    { ref: 'HV-102', kind: 'valve', action: 'close-lock-tag', via: ['L-105'] },
  ]);
  assert.deepEqual(
    result.issues.map((i) => `${i.code} ${i.refs.join(',')}`),
    ['W_NO_PRESSURE_GAUGE L-105', 'I_INSTRUMENTS_AFFECTED PI-101', 'I_NOT_AN_ISOLATION_POINT NRV-101', 'I_SINGLE_BLOCK_ONLY HV-101,HV-102'],
  );
  assert.deepEqual(result.drawings, [{
    id: 'PID-101', number: 'PID-101-001', title: 'Feed drum, feed pump and feed cooler',
    revision: 'C', revisionDate: '2026-09-14', asBuiltVerifiedBy: 'Demo Verifier', asBuiltVerifiedOn: '2026-09-20',
  }]);
});

// ---------- Variant catalogue ----------

for (const variant of VARIANTS) {
  test(`${variant.id}: ${variant.description}`, () => {
    const project = loadExample();
    variant.apply(project);
    const result = run(project, variant.target);
    const refused = variant.expect.refused ?? variant.expect.isolation?.refused;

    if (refused) {
      assert.equal(result.refused, true, show(result));
      assert.equal(result.ok, false);
      assert.equal(result.isolationPoints, undefined, 'a refusal must not carry an isolation list');
      assert.deepEqual(errorCodes(result.issues), [...refused].sort());
      return;
    }

    const expected = variant.expect.isolation;
    if (expected.sameAsBase) {
      for (const target of Object.keys(BASE_EXPECTATIONS)) {
        const shuffled = loadExample();
        variant.apply(shuffled);
        assert.deepEqual(run(shuffled, target), run(loadExample(), target), target);
      }
      return;
    }

    assert.equal(result.refused, false, show(result));
    assert.equal(result.ok, expected.ok, show(result));
    assert.deepEqual(pointRefs(result), expected.points);
    assertExactErrors(result, expected.errors);
    assertContains(ofSeverity(result, 'warning'), expected.warnings, 'warnings');
    assertContains(ofSeverity(result, 'info'), expected.infos, 'infos');
    for (const code of expected.absent ?? []) assert.ok(!result.issues.some((i) => i.code === code), `unexpected ${code}
${show(result)}`);
    if (expected.energySources) assert.deepEqual(result.energySources, expected.energySources);
    if (expected.failOpenValves) assert.deepEqual(result.failOpenValves, expected.failOpenValves);
    if (expected.sections) assert.deepEqual(result.sections.map((s) => s.members), expected.sections);
  });
}

// ---------- Further rules and edge cases ----------

function withP101(apply) {
  const project = loadExample();
  apply(project);
  return run(project, 'P-101');
}
const find = (p, collection, id) => p[collection].find((x) => x.id === id);

test('decision 2: extra equipment inside the envelope is listed with its path', () => {
  const result = withP101((p) => { find(p, 'valves', 'HV-101').type = 'check'; });
  assert.deepEqual(result.additionalEquipment, [{ ref: 'V-101', path: ['P-101', 'HV-101', 'V-101'] }]);
});

test('manual valve overridden to not isolating is passed through and splits', () => {
  const result = withP101((p) => {
    find(p, 'valves', 'HV-102').isolationOverride = { canIsolate: false, reason: 'passing', by: 'b', on: '2026-10-01' };
  });
  assert.deepEqual(pointRefs(result), ['HV-101', 'HV-103', 'HV-104', 'HV-105']);
  assert.ok(result.sections.some((s) => isDeepStrictEqual(s.members, ['L-105'])), 'HV-102 must split');
});

test('pass-through valve with three connections is an error', () => {
  const result = withP101((p) => {
    p.terminals.push({ id: 'OPC-09', tag: 'OPC-09', kind: 'off-page', drawing: 'PID-101' });
    p.lines.push({ id: 'L-199', from: 'NRV-101', to: 'OPC-09', drawing: 'PID-101' });
  });
  assert.ok(result.issues.some((i) => i.code === 'E_TOO_MANY_CONNECTIONS' && i.refs[0] === 'NRV-101'));
  assert.ok(result.issues.some((i) => i.code === 'E_UNISOLATED_PATH' && i.refs[0] === 'OPC-09'));
  assert.equal(result.ok, false);
});

test('junction with a single connection is a missing connection', () => {
  const result = withP101((p) => {
    p.junctions.push({ id: 'J-9', drawing: 'PID-101' });
    p.lines.push({ id: 'L-199', from: 'P-101', to: 'J-9', drawing: 'PID-101' });
  });
  assert.ok(result.issues.some((i) => i.code === 'E_MISSING_CONNECTION' && i.refs[0] === 'J-9'));
});

test('isolating valve with an undrawn other side is an isolation point with a warning', () => {
  const result = withP101((p) => {
    p.valves.push({ id: 'HV-199', tag: 'HV-199', type: 'manual', drawing: 'PID-101' });
    p.lines.push({ id: 'L-199', from: 'P-101', to: 'HV-199', drawing: 'PID-101' });
  });
  assert.ok(pointRefs(result).includes('HV-199'));
  assert.ok(result.issues.some((i) => i.code === 'W_ISOLATOR_OPEN_END' && i.refs[0] === 'HV-199'));
});

test('blinds: blind flange closes a pipe end, spectacle blind needs two connections', () => {
  const result = withP101((p) => {
    p.blinds.push(
      { id: 'BF-1', tag: 'BF-1', type: 'blind-flange', drawing: 'PID-101' },
      { id: 'SB-1', tag: 'SB-1', type: 'spectacle', drawing: 'PID-101' },
    );
    p.lines.push(
      { id: 'L-198', from: 'P-101', to: 'BF-1', drawing: 'PID-101' },
      { id: 'L-199', from: 'P-101', to: 'SB-1', drawing: 'PID-101' },
    );
  });
  const bf = result.isolationPoints.find((pt) => pt.ref === 'BF-1');
  assert.deepEqual(bf, { ref: 'BF-1', kind: 'blind', action: 'blind', via: ['L-198'] });
  assert.ok(!result.issues.some((i) => i.refs.includes('BF-1') && i.severity !== 'info'));
  assert.ok(result.issues.some((i) => i.code === 'E_MISSING_CONNECTION' && i.refs[0] === 'SB-1'));
});

test('terminal to atmosphere is a warning, not an error', () => {
  const result = withP101((p) => {
    p.terminals.push({ id: 'ATM-1', tag: 'ATM-1', kind: 'atmosphere', drawing: 'PID-101' });
    p.lines.push({ id: 'L-199', from: 'P-101', to: 'ATM-1', drawing: 'PID-101' });
  });
  assert.ok(result.issues.some((i) => i.code === 'W_OPEN_TO_ATMOSPHERE' && isDeepStrictEqual(i.params.path, ['P-101', 'ATM-1'])));
  assert.equal(result.ok, true, show(result));
});

test('target without process connections: warning, and its single section needs drain and vent', () => {
  const project = loadExample();
  project.equipment.push({ id: 'T-1', tag: 'T-1', type: 'tank', drawing: 'PID-101' });
  const result = run(project, 'T-1');
  assert.deepEqual(result.sections.map((s) => s.members), [['T-1']]);
  assert.deepEqual(errorCodes(result.issues), ['E_NO_DRAIN', 'E_NO_VENT']);
  assert.ok(result.issues.some((i) => i.code === 'W_NO_PROCESS_CONNECTIONS'));
});

test('override for a section that already has a drain is reported as not needed', () => {
  const result = withP101((p) => {
    find(p, 'equipment', 'P-101').lototoOverrides = {
      noDrain: [{ section: 'P-101', method: 'm', by: 'b', on: '2026-10-01' }],
    };
  });
  assert.equal(result.ok, true);
  assert.ok(result.issues.some((i) => i.code === 'I_OVERRIDE_NOT_NEEDED'));
});

test('overrides of other equipment do not apply to this LOTOTO', () => {
  const result = withP101((p) => {
    p.vents.splice(p.vents.findIndex((v) => v.id === 'VT-103'), 1);
    find(p, 'equipment', 'V-101').lototoOverrides = {
      noVent: [{ section: 'L-104', method: 'm', by: 'b', on: '2026-10-01' }],
    };
  });
  assert.deepEqual(errorCodes(result.issues), ['E_NO_VENT']);
});

test('drain on a line outside the envelope is not part of the LOTOTO', () => {
  const result = withP101((p) => {
    p.drains.push({ id: 'DR-199', tag: 'DR-199', attachedTo: 'L-102', destination: 'open-drain', drawing: 'PID-101' });
  });
  assert.ok(!result.drains.includes('DR-199'));
});

test('unknown target and attachment as target are refused', () => {
  for (const target of ['X-999', 'DR-101']) {
    const result = run(loadExample(), target);
    assert.equal(result.refused, true);
    assert.deepEqual(errorCodes(result.issues), ['E_TARGET_NOT_FOUND']);
  }
});

test('repeated runs give identical results', () => {
  for (const target of Object.keys(BASE_EXPECTATIONS)) {
    assert.deepEqual(run(loadExample(), target), run(loadExample(), target));
  }
});

test('the input project is not modified', () => {
  const project = loadExample();
  const before = structuredClone(project);
  run(project, 'P-101');
  run(project, 'E-101');
  assert.deepEqual(project, before);
});

test('section without pressure gauge is a warning for the approver; a differential pressure gauge does not count', () => {
  const sectionWarnings = (result) => ofSeverity(result, 'warning').filter((i) => i.code === 'W_NO_PRESSURE_GAUGE').map((i) => i.refs.join(','));
  assert.deepEqual(sectionWarnings(run(loadExample(), 'P-101')), ['L-105']);
  const dp = withP101((p) => { find(p, 'instruments', 'PI-101').type = 'PDI'; });
  assert.deepEqual(sectionWarnings(dp), ['L-103,L-104,P-101', 'L-105']);
  const extraGauge = withP101((p) => {
    p.instruments.push({ id: 'PI-102', tag: 'PI-102', type: 'PI', attachedTo: 'L-105', drawing: 'PID-101' });
  });
  assert.deepEqual(sectionWarnings(extraGauge), []);
});
