import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalJson, inputHash, sha256Hex } from '../src/core/hash.js';
import { loadExample } from './helpers/project.js';

test('SHA-256 known vector', async () => {
  assert.equal(await sha256Hex('{}'), '44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a');
});

test('canonical JSON sorts keys at every level and drops undefined properties', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: 'x' }, e: undefined }), '{"a":{"c":"x","d":[3,{"y":2,"z":1}]},"b":1}');
  assert.equal(canonicalJson({ 'é': 1, e: 2, E: 3 }), '{"E":3,"e":2,"é":1}');
});

test('canonical JSON refuses values JSON cannot represent', () => {
  for (const value of [undefined, () => 1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => canonicalJson({ a: [value] }));
  }
});

test('hash format and stability', async () => {
  const hash = await inputHash(loadExample());
  assert.match(hash, /^sha256:[0-9a-f]{64}$/);
  assert.equal(await inputHash(loadExample()), hash);
});

test('key order in the file does not change the hash', async () => {
  const project = loadExample();
  const reordered = Object.fromEntries(Object.entries(project).reverse());
  reordered.valves = project.valves.map((v) => Object.fromEntries(Object.entries(v).reverse()));
  assert.equal(await inputHash(reordered), await inputHash(project));
});

test('stored documents do not change the hash, so approving does not void itself', async () => {
  const project = loadExample();
  const before = await inputHash(project);
  project.documents.push({
    id: 'DOC-1', kind: 'lototo', target: 'P-101', generatedAt: 'x', inputHash: before, status: 'approved',
    approval: { by: 'b', on: '2026-10-25' },
  });
  assert.equal(await inputHash(project), before);
});

test('any data change, including reordering an array, changes the hash', async () => {
  const base = await inputHash(loadExample());
  const changed = loadExample();
  changed.drawings[0].revision = 'D';
  assert.notEqual(await inputHash(changed), base);
  const reordered = loadExample();
  reordered.valves.reverse();
  assert.notEqual(await inputHash(reordered), base);
});

test('drawing file: only its SHA-256 counts; renaming it or leaving its content out does not change the hash', async () => {
  const { TEST_DRAWING_FILE } = await import('./helpers/variants.js');
  const withFile = (changes) => {
    const project = loadExample();
    project.drawings[0].file = { ...TEST_DRAWING_FILE, ...changes };
    for (const [key, value] of Object.entries(changes)) if (value === undefined) delete project.drawings[0].file[key];
    return inputHash(project);
  };
  const base = await withFile({});
  assert.notEqual(base, await inputHash(loadExample()), 'attaching a file changes the hash');
  assert.equal(await withFile({ name: 'renamed copy.pdf' }), base);
  assert.equal(await withFile({ data: undefined }), base);
  assert.equal(await withFile({ size: 1, mediaType: 'image/png' }), base);
  assert.notEqual(await withFile({ sha256: 'f'.repeat(64) }), base, 'another file voids an approval');
});
