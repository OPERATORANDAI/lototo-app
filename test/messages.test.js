// Messages in operator language (CLAUDE.md "Bekende beperkingen", 2026-12-01): no technical field
// names or code words; the code, severity and parameters of an issue are unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatIssue } from '../src/core/lototo-render.js';
import { validateProject } from '../src/core/validate.js';
import { fixFor } from '../src/ui/fixes.js';
import { createTranslator } from '../src/i18n/i18n.js';
import { glossary, loadExample, messages, schema } from './helpers/project.js';

const tr = (language) => createTranslator({ messages: messages[language], glossary, language });
const text = (issue, language = 'nl') => formatIssue(issue, { labels: {} }, tr(language)).message;
const find = (issues, code) => issues.find((i) => i.code === code);

test('no message names a technical field, an internal code word or an encoding', () => {
  const technical = /\b(fromSide|toSide|attachedTo|canIsolate|isolationOverride|lototoOverrides|base64|additionalProperties|minLength|node|endpoint)\b|\(keyword\)/;
  for (const language of ['nl', 'en']) {
    for (const [key, value] of Object.entries(messages[language])) {
      if (!key.startsWith('issue.')) continue;
      assert.doesNotMatch(value.replace(/\{\w+\}/g, ''), technical, `${language} ${key}`);
    }
  }
});

test('E_SIDE_REQUIRED for a line: a sentence in operator words, and "Zijde kiezen" goes to the side field of that end', () => {
  const project = loadExample();
  delete project.lines.find((l) => l.id === 'L-110').toSide;
  const issue = find(validateProject(project, schema), 'E_SIDE_REQUIRED');
  assert.deepEqual(issue.params, { field: 'toSide', node: 'E-101', side: null }, 'parameters unchanged');
  assert.equal(text(issue), 'Leiding L-110 sluit aan op E-101, maar er staat niet bij op welke zijde (bijvoorbeeld proceszijde of koelwaterzijde).');
  assert.equal(text(issue, 'en'), 'Line L-110 connects to E-101, but it does not say on which side (for example process side or cooling water side).');
  assert.deepEqual(fixFor(issue), { kind: 'chooseSide', item: 'L-110', field: 'toSide' });
});

test('side messages for an attachment and for a drain/vent override read as such', () => {
  const attachment = { severity: 'error', code: 'E_SIDE_REQUIRED', refs: ['DR-104'], params: { field: 'side', node: 'E-101', side: null } };
  assert.equal(text(attachment), 'DR-104 zit op E-101, maar er staat niet bij op welke zijde (bijvoorbeeld proceszijde of koelwaterzijde).');
  const override = { severity: 'error', code: 'E_SIDE_UNKNOWN', refs: ['E-101'], params: { field: 'lototoOverrides.noDrain.side', node: 'E-101', side: 'shell' } };
  assert.equal(text(override), 'Een overrule aftap/vent bij E-101 noemt de zijde „shell” van E-101, maar E-101 heeft die zijde niet.');
  const line = { severity: 'error', code: 'E_SIDE_NOT_APPLICABLE', refs: ['L-104'], params: { field: 'fromSide', node: 'P-101', side: 'x' } };
  assert.equal(text(line, 'en'), 'Line L-104 connects to P-101 with a side, but P-101 has no sides. Leave the side empty.');
});

test('line ends, kinds of items and override dates are named in words', () => {
  assert.equal(text({ severity: 'error', code: 'E_LINE_ENDPOINT_UNKNOWN', refs: ['L-1'], params: { endpoint: 'from', value: 'X-9' } }),
    'Leiding L-1: het begin is aangesloten op X-9, maar dat onderdeel bestaat niet.');
  assert.equal(text({ severity: 'error', code: 'E_DUPLICATE_ID', refs: ['A'], params: { collections: ['valves', 'lines'] } }),
    'Het interne nummer A wordt door meer dan één onderdeel gebruikt (Afsluiters en kleppen, Leidingen); verwijzingen ernaar zijn niet eenduidig.');
  assert.equal(text({ severity: 'error', code: 'E_INVALID_DATE', refs: ['E-101'], params: { field: 'lototoOverrides.noVent.on', value: '2026-02-30' } }),
    'E-101: de datum van de overrule geen vent is geen bestaande datum (2026-02-30).');
});
