// Writes test/fixtures/lototo-baseline.json: input and output hash of every LOTOTO that can be made
// from the test data (see test/helpers/baseline.js). Run it ONLY when the user has agreed that the
// outcome of the isolation changes; test/lototo-baseline.test.js guards the file otherwise.
// Usage: node scripts/lototo-baseline.js
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { computeBaseline } from '../test/helpers/baseline.js';

const target = fileURLToPath(new URL('../test/fixtures/lototo-baseline.json', import.meta.url));
const cases = await computeBaseline();
writeFileSync(target, `${JSON.stringify(cases, null, 1)}\n`);
const count = Object.values(cases).reduce((n, c) => n + (c.refused ? 0 : Object.keys(c.lototos ?? c).length), 0);
console.log(`${Object.keys(cases).length} cases, ${count} LOTOTOs -> ${target}`);
