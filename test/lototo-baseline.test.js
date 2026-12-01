// Regression guard (CLAUDE.md "Regressie-nulmeting"): every LOTOTO that can be made from the test
// data must keep its input and output hash. A difference means the outcome of the isolation (or
// the LOTOTO content, or a DEXPI import) changed: stop and report it to the user. Only after the
// user has agreed to that change: `node scripts/lototo-baseline.js` and commit the new file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeBaseline } from './helpers/baseline.js';

const expected = JSON.parse(readFileSync(new URL('./fixtures/lototo-baseline.json', import.meta.url), 'utf8'));
const actual = await computeBaseline();

test('the baseline covers the same cases (variants and DEXPI files) as the test data', () => {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(),
    'cases added or removed: regenerate the baseline only for new cases, never to hide a changed outcome');
});

for (const name of Object.keys(expected)) {
  test(`unchanged LOTOTO hashes: ${name}`, () => {
    assert.deepEqual(actual[name], expected[name]);
  });
}
