import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createTranslator, pickLanguage, SUPPORTED_LANGUAGES } from '../src/i18n/i18n.js';
import { LAYERS } from '../src/core/completeness.js';
import { glossary, messages, schema } from './helpers/project.js';

const translators = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((language) => [language, createTranslator({ messages: messages[language], glossary, language })]),
);

test('nl and en have exactly the same message keys', () => {
  assert.deepEqual(Object.keys(messages.nl).sort(), Object.keys(messages.en).sort());
});

test('nl and en templates use the same parameters', () => {
  const paramsOf = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const key of Object.keys(messages.nl)) {
    assert.deepEqual(paramsOf(messages.nl[key]), paramsOf(messages.en[key]), key);
  }
});

test('every glossary term exists in every language', () => {
  for (const [key, entry] of Object.entries(glossary)) {
    for (const language of SUPPORTED_LANGUAGES) {
      assert.equal(typeof entry[language], 'string', `${key}.${language}`);
      assert.notEqual(entry[language].trim(), '', `${key}.${language}`);
    }
  }
});

test('every schema enum value has a glossary term', () => {
  const groups = {
    equipmentType: schema.$defs.equipment.properties.type.enum,
    valveType: schema.$defs.valve.properties.type.enum,
    valveBody: schema.$defs.valve.properties.body.enum,
    blindType: schema.$defs.blind.properties.type.enum,
    terminalKind: schema.$defs.terminal.properties.kind.enum,
    destination: schema.$defs.attachmentPoint.properties.destination.enum,
    energyKind: schema.$defs.energySource.properties.kind.enum,
    isolationDevice: schema.$defs.energySource.properties.isolationDevice.properties.type.enum,
    layer: LAYERS,
    severity: ['error', 'warning', 'info'],
  };
  for (const [group, values] of Object.entries(groups)) {
    for (const value of values) assert.ok(glossary[`${group}.${value}`], `${group}.${value}`);
  }
});

test('every issue code used in the core has a message in every language', () => {
  const dir = new URL('../src/core/', import.meta.url);
  const codes = new Set();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    const source = readFileSync(new URL(file, dir), 'utf8');
    for (const match of source.matchAll(/'([EWI]_[A-Z_]+)'/g)) codes.add(match[1]);
  }
  assert.ok(codes.size > 40, `found only ${codes.size} codes`);
  for (const code of codes) {
    for (const language of SUPPORTED_LANGUAGES) assert.ok(messages[language][`issue.${code}`], `${language}: issue.${code}`);
  }
});

test('translator inserts parameters verbatim and never translates them', () => {
  const t = translators.nl;
  assert.equal(t('step.stop', { equipment: 'P-101 "pump"' }), 'Stop P-101 "pump" via de normale bediening.');
  assert.equal(t('term.valveType.check'), 'terugslagklep');
  assert.equal(translators.en('term.valveType.check'), 'check valve');
});

test('translator throws on a missing key or parameter, never shows a silent gap', () => {
  const t = translators.en;
  assert.throws(() => t('does.not.exist'), /Missing translation "does.not.exist"/);
  assert.throws(() => t('term.valveType.gate'), /Missing translation/);
  assert.throws(() => t('step.stop'), /Missing parameter "equipment"/);
  assert.equal(t.has('step.stop'), true);
  assert.equal(t.has('term.valveType.gate'), false);
  assert.throws(() => createTranslator({ messages: {}, glossary: {}, language: 'de' }), /Unsupported language/);
});

test('language is taken from the browser preference, falling back to English', () => {
  assert.equal(pickLanguage(['nl-NL', 'en-US']), 'nl');
  assert.equal(pickLanguage(['de-DE', 'EN-gb']), 'en');
  assert.equal(pickLanguage(['de-DE', 'fr']), 'en');
  assert.equal(pickLanguage(undefined), 'en');
  assert.equal(pickLanguage(['fr'], 'nl'), 'nl');
});

test('every schema property has a form label in every language', () => {
  const names = new Set();
  const walk = (node) => {
    for (const [name, child] of Object.entries(node.properties ?? {})) {
      names.add(name);
      walk(child);
    }
    if (node.items) walk(node.items);
  };
  Object.values(schema.$defs).forEach(walk);
  assert.ok(names.size > 50, `found only ${names.size} property names`);
  for (const name of names) {
    for (const language of SUPPORTED_LANGUAGES) assert.ok(messages[language][`ui.field.${name}`], `${language}: ui.field.${name}`);
  }
});

test('the UI uses only keys that exist', () => {
  const dir = new URL('../src/ui/', import.meta.url);
  const used = new Set();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    const source = readFileSync(new URL(file, dir), 'utf8');
    for (const match of source.matchAll(/t\('((?:ui|lototo)\.[A-Za-z.]+)'/g)) used.add(match[1]);
  }
  assert.ok(used.size > 30, `found only ${used.size} keys`);
  for (const key of used) {
    for (const language of SUPPORTED_LANGUAGES) assert.ok(messages[language][key], `${language}: ${key}`);
  }
});
