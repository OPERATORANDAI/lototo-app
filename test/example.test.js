// Step 1 sanity checks for the schema and the sample unit.
// Full schema validation and structural checks follow in src/core/validate.js (step 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

const schema = readJson('../schema/project.schema.json');
const example = readJson('../examples/unit-101.json');

function collectRefs(node, refs = []) {
  if (Array.isArray(node)) node.forEach((n) => collectRefs(n, refs));
  else if (node && typeof node === 'object') {
    if (typeof node.$ref === 'string') refs.push(node.$ref);
    Object.values(node).forEach((v) => collectRefs(v, refs));
  }
  return refs;
}

function resolveRef(ref) {
  assert.match(ref, /^#\/\$defs\/[A-Za-z]+$/, `unsupported $ref form: ${ref}`);
  return schema.$defs[ref.slice('#/$defs/'.length)];
}

test('schema uses JSON Schema draft 2020-12', () => {
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
});

test('every $ref in the schema resolves to a $defs entry', () => {
  for (const ref of collectRefs(schema)) {
    assert.ok(resolveRef(ref), `unresolved $ref: ${ref}`);
  }
});

test('valve schema does not store canIsolate (it is derived in code)', () => {
  assert.equal(schema.$defs.valve.properties.canIsolate, undefined);
});

test('example has the schema version the schema expects', () => {
  assert.equal(example.schemaVersion, schema.properties.schemaVersion.const);
});

test('example top level: required keys present, no undeclared keys', () => {
  for (const key of schema.required) assert.ok(key in example, `missing required key: ${key}`);
  for (const key of Object.keys(example)) {
    assert.ok(key in schema.properties, `undeclared top-level key: ${key}`);
  }
});

test('example items: required keys present, no undeclared keys', () => {
  for (const [collection, items] of Object.entries(example)) {
    const itemsSchema = schema.properties[collection].items;
    if (!itemsSchema) continue;
    const def = resolveRef(itemsSchema.$ref);
    for (const item of items) {
      for (const key of def.required) {
        assert.ok(key in item, `${collection}/${item.id}: missing required key ${key}`);
      }
      for (const key of Object.keys(item)) {
        assert.ok(key in def.properties, `${collection}/${item.id}: undeclared key ${key}`);
      }
    }
  }
});

test('example drawing carries the mandatory P&ID revision data', () => {
  for (const d of example.drawings) {
    for (const key of ['revision', 'revisionDate', 'asBuiltVerifiedBy', 'asBuiltVerifiedOn']) {
      assert.ok(d[key], `drawing ${d.id}: ${key} missing`);
    }
  }
});
