import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VALVE_TYPES, canIsolate, isOverrideAllowed, splitsSections } from '../src/core/valve-rules.js';
import { schema } from './helpers/project.js';

const valve = (type, isolationOverride) => ({ id: 'X-1', type, ...(isolationOverride && { isolationOverride }) });
const toIsolating = { canIsolate: true, reason: 'r', by: 'b', on: '2026-10-01' };
const toNotIsolating = { canIsolate: false, reason: 'passing valve', by: 'b', on: '2026-10-01' };

test('valve types match the schema enum exactly', () => {
  assert.deepEqual([...VALVE_TYPES].sort(), [...schema.$defs.valve.properties.type.enum].sort());
});

test('default canIsolate per type (CLAUDE.md "Kleptypen")', () => {
  const expected = { manual: true, control: false, 'on-off': false, check: false, safety: false, unknown: false };
  for (const type of VALVE_TYPES) assert.equal(canIsolate(valve(type)), expected[type], type);
});

test('override to not isolating is allowed for every type', () => {
  for (const type of VALVE_TYPES) {
    assert.equal(isOverrideAllowed(valve(type, toNotIsolating)), true, type);
    assert.equal(canIsolate(valve(type, toNotIsolating)), false, type);
  }
});

test('override to isolating is allowed only for on-off', () => {
  for (const type of VALVE_TYPES) {
    assert.equal(isOverrideAllowed(valve(type, toIsolating)), type === 'on-off', type);
  }
  assert.equal(canIsolate(valve('on-off', toIsolating)), true);
});

test('canIsolate throws on a forbidden override instead of guessing', () => {
  for (const type of ['manual', 'control', 'check', 'safety', 'unknown']) {
    assert.throws(() => canIsolate(valve(type, toIsolating)), /not allowed/, type);
  }
});

test('section splitting (CLAUDE.md decision 7): only fail-open control and on-off valves with actuator energy do not split', () => {
  for (const type of ['control', 'on-off']) {
    for (const failPosition of ['FC', 'FL', 'none', undefined]) {
      for (const energy of [true, false]) {
        assert.equal(splitsSections({ id: 'X-1', type, failPosition }, energy), true, `${type} ${failPosition} ${energy}`);
      }
    }
    assert.equal(splitsSections({ id: 'X-1', type, failPosition: 'FO' }, true), false, `${type} FO with actuator energy`);
    assert.equal(splitsSections({ id: 'X-1', type, failPosition: 'FO' }, false), true, `${type} FO without actuator energy`);
    assert.equal(splitsSections({ id: 'X-1', type, failPosition: 'FO' }), true, `${type} FO, energy not stated`);
  }
  for (const type of ['manual', 'check', 'safety', 'unknown']) {
    assert.equal(splitsSections(valve(type), true), true, type);
    assert.equal(splitsSections({ ...valve(type), failPosition: 'FO' }, true), true, `${type} FO`);
  }
  assert.equal(splitsSections(valve('manual', toNotIsolating), true), true, 'manual overridden to not isolating');
  assert.equal(splitsSections({ ...valve('on-off', toIsolating), failPosition: 'FO' }, true), true, 'on-off overridden to isolating');
});

test('a type outside the table throws', () => {
  assert.throws(() => canIsolate(valve('gate')), /Unknown valve type: gate/);
  assert.throws(() => isOverrideAllowed(valve('gate', toIsolating)), /Unknown valve type/);
});
