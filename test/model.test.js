import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPressureGauge } from '../src/core/model.js';

test('pressure gauge: ISA P with a readout function', () => {
  for (const type of ['PI', 'PT', 'PG', 'PIT', 'PIC', 'PR', 'pi', ' PI ']) assert.equal(isPressureGauge({ type }), true, type);
});

test('not a pressure gauge: differential pressure, switches, elements, other variables', () => {
  for (const type of ['PDI', 'PDT', 'PSH', 'PSL', 'PSV', 'PE', 'P', 'TI', 'LT', 'FI', '']) {
    assert.equal(isPressureGauge({ type }), false, type);
  }
});
