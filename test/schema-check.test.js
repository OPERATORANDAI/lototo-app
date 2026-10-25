import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertSupportedSchema, validateAgainstSchema } from '../src/core/schema-check.js';
import { loadExample, schema } from './helpers/project.js';

const tiny = {
  type: 'object',
  required: ['id', 'kind'],
  additionalProperties: false,
  properties: {
    id: { $ref: '#/$defs/id' },
    kind: { enum: ['a', 'b'] },
    version: { const: 1 },
    name: { type: 'string', minLength: 2 },
    count: { type: 'integer' },
    ratio: { type: 'number' },
    flag: { type: 'boolean' },
    list: { type: 'array', minItems: 1, items: { type: 'string' } },
    'a/b': { type: 'string' },
  },
  $defs: { id: { type: 'string', pattern: '^[A-Z]+-\\d+$' } },
};

const keywords = (errors) => errors.map((e) => `${e.path}:${e.keyword}`).sort();

test('project schema uses only the supported subset', () => {
  assert.doesNotThrow(() => assertSupportedSchema(schema));
});

test('sample unit is valid against the project schema', () => {
  assert.deepEqual(validateAgainstSchema(loadExample(), schema), []);
});

test('valid data gives no errors', () => {
  const data = { id: 'HV-1', kind: 'a', version: 1, name: 'ok', count: 3, ratio: 0.5, flag: true, list: ['x'] };
  assert.deepEqual(validateAgainstSchema(data, tiny), []);
});

test('reports required, enum, additionalProperties and $ref pattern errors', () => {
  const errors = validateAgainstSchema({ id: 'hv1', extra: true }, tiny);
  assert.deepEqual(keywords(errors), ['/id:pattern', ':additionalProperties', ':required']);
  assert.deepEqual(validateAgainstSchema({ id: 'HV-1', kind: 'c' }, tiny).map((e) => e.keyword), ['enum']);
});

test('reports type, const, minLength and minItems errors', () => {
  const data = { id: 'HV-1', kind: 'a', version: 2, name: 'x', count: 1.5, ratio: '1', flag: 'yes', list: [] };
  assert.deepEqual(keywords(validateAgainstSchema(data, tiny)), [
    '/count:type', '/flag:type', '/list:minItems', '/name:minLength', '/ratio:type', '/version:const',
  ]);
});

test('NaN and Infinity are not numbers', () => {
  for (const ratio of [Number.NaN, Number.POSITIVE_INFINITY]) {
    const errors = validateAgainstSchema({ id: 'HV-1', kind: 'a', ratio }, tiny);
    assert.deepEqual(keywords(errors), ['/ratio:type']);
  }
});

test('array items are validated with their index in the path', () => {
  const errors = validateAgainstSchema({ id: 'HV-1', kind: 'a', list: ['x', 2] }, tiny);
  assert.deepEqual(keywords(errors), ['/list/1:type']);
});

test('path segments are escaped as JSON Pointer', () => {
  const errors = validateAgainstSchema({ id: 'HV-1', kind: 'a', 'a/b': 1 }, tiny);
  assert.deepEqual(keywords(errors), ['/a~1b:type']);
});

test('null is not an object and arrays are not objects', () => {
  assert.deepEqual(keywords(validateAgainstSchema(null, tiny)), [':type']);
  assert.deepEqual(keywords(validateAgainstSchema([], tiny)), [':type']);
});

test('unsupported keywords throw instead of being ignored', () => {
  assert.throws(() => assertSupportedSchema({ type: 'string', format: 'date' }), /Unsupported schema keyword "format"/);
  assert.throws(() => assertSupportedSchema({ properties: { a: { oneOf: [] } } }), /"oneOf" at #\/properties\/a/);
  assert.throws(() => assertSupportedSchema({ type: ['string', 'null'] }), /Unsupported schema type/);
  assert.throws(() => assertSupportedSchema({ additionalProperties: {} }), /additionalProperties/);
  assert.throws(() => assertSupportedSchema({ $ref: 'other.json#/x' }), /local/);
});

test('unresolved $ref throws', () => {
  assert.throws(() => validateAgainstSchema('x', { $ref: '#/$defs/missing' }), /Unresolved \$ref/);
});
