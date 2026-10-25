// Validator for the subset of JSON Schema (draft 2020-12) that schema/project.schema.json uses.
// Keeps the schema file the single source of truth without a runtime dependency.
// Any keyword outside the subset throws, so the schema can never rely on a rule that is
// silently not enforced.

const SUPPORTED_KEYWORDS = new Set([
  '$schema', '$id', '$defs', '$ref', 'title', 'description',
  'type', 'required', 'properties', 'additionalProperties', 'items',
  'enum', 'const', 'pattern', 'minLength', 'minItems',
]);
const SUPPORTED_TYPES = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean']);
const REF_PREFIX = '#/$defs/';

export function assertSupportedSchema(schema, at = '#') {
  for (const keyword of Object.keys(schema)) {
    if (!SUPPORTED_KEYWORDS.has(keyword)) {
      throw new Error(`Unsupported schema keyword "${keyword}" at ${at}`);
    }
  }
  if ('type' in schema && !SUPPORTED_TYPES.has(schema.type)) {
    throw new Error(`Unsupported schema type ${JSON.stringify(schema.type)} at ${at}`);
  }
  if ('additionalProperties' in schema && schema.additionalProperties !== false) {
    throw new Error(`Only "additionalProperties": false is supported, at ${at}`);
  }
  if ('$ref' in schema && !schema.$ref.startsWith(REF_PREFIX)) {
    throw new Error(`Only local "${REF_PREFIX}..." references are supported, at ${at}`);
  }
  for (const [key, sub] of Object.entries(schema.properties ?? {})) {
    assertSupportedSchema(sub, `${at}/properties/${key}`);
  }
  if (schema.items) assertSupportedSchema(schema.items, `${at}/items`);
  for (const [key, sub] of Object.entries(schema.$defs ?? {})) {
    assertSupportedSchema(sub, `${at}/$defs/${key}`);
  }
}

// Returns a list of { path, keyword, ...details }; empty when valid.
// path is a JSON Pointer into the data (RFC 6901).
export function validateAgainstSchema(data, rootSchema) {
  assertSupportedSchema(rootSchema);
  const errors = [];
  visit(data, rootSchema, '', rootSchema, errors);
  return errors;
}

function visit(value, schema, path, root, errors) {
  if (schema.$ref !== undefined) {
    const name = schema.$ref.slice(REF_PREFIX.length);
    if (!Object.hasOwn(root.$defs ?? {}, name)) throw new Error(`Unresolved $ref ${schema.$ref}`);
    visit(value, root.$defs[name], path, root, errors);
  }
  if ('const' in schema && value !== schema.const) {
    errors.push({ path, keyword: 'const', expected: schema.const });
  }
  if (schema.enum !== undefined && !schema.enum.includes(value)) {
    errors.push({ path, keyword: 'enum', allowed: schema.enum });
  }
  if (schema.type !== undefined && !hasType(value, schema.type)) {
    errors.push({ path, keyword: 'type', expected: schema.type });
    return;
  }

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && [...value].length < schema.minLength) {
      errors.push({ path, keyword: 'minLength', limit: schema.minLength });
    }
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, 'u').test(value)) {
      errors.push({ path, keyword: 'pattern', pattern: schema.pattern });
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push({ path, keyword: 'minItems', limit: schema.minItems });
    }
    if (schema.items) {
      value.forEach((item, i) => visit(item, schema.items, `${path}/${i}`, root, errors));
    }
  }

  if (isPlainObject(value)) {
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(value, key)) errors.push({ path, keyword: 'required', property: key });
    }
    const properties = schema.properties ?? {};
    for (const [key, child] of Object.entries(value)) {
      if (Object.hasOwn(properties, key)) {
        visit(child, properties[key], `${path}/${escapePointer(key)}`, root, errors);
      } else if (schema.additionalProperties === false) {
        errors.push({ path, keyword: 'additionalProperties', property: key });
      }
    }
  }
}

function hasType(value, type) {
  switch (type) {
    case 'object': return isPlainObject(value);
    case 'array': return Array.isArray(value);
    case 'string': return typeof value === 'string';
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'integer': return Number.isInteger(value);
    case 'boolean': return typeof value === 'boolean';
    default: throw new Error(`Unsupported schema type ${type}`);
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function escapePointer(key) {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}
