// Output hash of a LOTOTO and the comparison with an approved one (CLAUDE.md step 8, option e):
// the validity of an approval follows the outcome, never the app version number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareDexpiImport } from '../src/core/dexpi-import.js';
import { emptyProject } from '../src/core/edit.js';
import { outputHash } from '../src/core/hash.js';
import { generateIsolation } from '../src/core/isolation.js';
import { buildLototo, compareWithApproved, generateLototo, lototoSummary } from '../src/core/lototo.js';
import { renderLototoMarkdown } from '../src/core/lototo-render.js';
import { parseProjectFile, serializeProject } from '../src/core/project-file.js';
import { createTranslator } from '../src/i18n/i18n.js';
import { VERSION } from '../src/version.js';
import { C01, readFixture } from './helpers/dexpi.js';
import { glossary, loadExample, messages, schema } from './helpers/project.js';
import { VARIANT_BY_ID } from './helpers/variants.js';

const AT = '2026-11-30T10:00:00Z';
const tr = (language) => createTranslator({ messages: messages[language], glossary, language });
const make = (project, target = 'P-101', options = {}) => generateLototo(project, target, schema, { generatedAt: AT, ...options });

// The approval a stored document would hold (CLAUDE.md "Later": recording it in the app).
const approvedFrom = (doc) => ({ inputHash: doc.inputHash, outputHash: doc.outputHash, appVersion: doc.appVersion, summary: lototoSummary(doc) });

test('every LOTOTO carries the app version and an output hash, shown beside the input hash in nl and en', async () => {
  const doc = await make(loadExample());
  assert.equal(doc.appVersion, VERSION);
  assert.match(doc.outputHash, /^sha256:[0-9a-f]{64}$/);
  assert.equal(doc.outputHash, await outputHash(doc));
  const nl = renderLototoMarkdown(doc, tr('nl'));
  const en = renderLototoMarkdown(doc, tr('en'));
  assert.ok(nl.includes(`- Uitvoerkenmerk: \`${doc.outputHash}\``));
  assert.ok(nl.includes(`- Gemaakt met LOTOTO-generator v${VERSION}`));
  assert.ok(en.includes(`- Output fingerprint: \`${doc.outputHash}\``));
  assert.ok(en.includes(`- Made with LOTOTO generator v${VERSION}`));
  const line = (text, label) => text.split('\n').find((l) => l.startsWith(`- ${label}:`));
  assert.equal(line(nl, 'Uitvoerkenmerk').split('`')[1], line(en, 'Output fingerprint').split('`')[1], 'nl and en: same output hash');
});

test('same input gives the same output hash; date and app version do not count', async () => {
  const a = await make(loadExample());
  const b = await make(loadExample(), 'P-101', { generatedAt: '2030-01-01T00:00:00Z', appVersion: '9.9.9' });
  assert.equal(b.outputHash, a.outputHash);
  assert.equal(b.inputHash, a.inputHash);
});

test('shuffled input: another input hash (order counts), but the same LOTOTO and so the same output hash', async () => {
  const shuffled = loadExample();
  VARIANT_BY_ID.M18.apply(shuffled);
  for (const target of ['P-101', 'E-101', 'V-101']) {
    const [a, b] = [await make(loadExample(), target), await make(shuffled, target)];
    assert.notEqual(b.inputHash, a.inputHash, target);
    assert.equal(b.outputHash, a.outputHash, target);
  }
});

test('other isolation logic for the same input gives another output hash', async () => {
  const project = loadExample();
  const isolation = generateIsolation(project, 'P-101', schema);
  const base = buildLototo(project, isolation, { generatedAt: AT, inputHash: 'sha256:x' });
  // As if a later version found one isolation point less and one issue more.
  const other = structuredClone(isolation);
  other.isolationPoints = other.isolationPoints.slice(1);
  other.issues = [...other.issues, { severity: 'warning', code: 'W_OPEN_TO_ATMOSPHERE', refs: ['L-105'], params: {} }];
  const changed = buildLototo(project, other, { generatedAt: AT, inputHash: 'sha256:x' });
  assert.notEqual(await outputHash(changed), await outputHash(base));
  // Every part of the document counts, also one added later.
  assert.notEqual(await outputHash({ ...base, somethingNew: 1 }), await outputHash(base));
});

test('a drawing or DEXPI file renamed or left out of an export changes neither hash', async () => {
  const { project } = await prepareDexpiImport(emptyProject('T'), 'c01.xml', readFixture(C01));
  const small = parseProjectFile(serializeProject(project, { omitDrawingFiles: true }), schema);
  const renamed = structuredClone(project);
  renamed.drawings[0].dexpi.file.name = 'other-name.xml';
  const [a, b, c] = [await make(project, 'P4712'), await make(small, 'P4712'), await make(renamed, 'P4712')];
  assert.equal(b.inputHash, a.inputHash);
  assert.equal(b.outputHash, a.outputHash, 'contents left out');
  assert.equal(c.outputHash, a.outputHash, 'renamed');
  const other = structuredClone(project);
  other.drawings[0].dexpi.file.sha256 = 'f'.repeat(64);
  assert.notEqual((await make(other, 'P4712')).outputHash, a.outputHash, 'another file does count');
});

test('compared with the approved LOTOTO: unchanged with another app version, so the approval stays valid', async () => {
  const approved = approvedFrom(await make(loadExample(), 'P-101', { appVersion: '0.1.0' }));
  const now = await make(loadExample(), 'P-101', { appVersion: '0.2.0' });
  assert.deepEqual(compareWithApproved(approved, now), { state: 'unchanged', from: '0.1.0', to: '0.2.0' });
});

test('compared with the approved LOTOTO: another outcome for the same input lapses it, with what changed', async () => {
  const project = loadExample();
  const doc = await make(project, 'P-101', { appVersion: '0.1.0' });
  const approved = approvedFrom(doc);
  const isolation = generateIsolation(project, 'P-101', schema);
  const other = structuredClone(isolation);
  other.isolationPoints = other.isolationPoints.filter((p) => p.ref !== 'HV-102');
  other.issues = [...other.issues, { severity: 'warning', code: 'W_OPEN_TO_ATMOSPHERE', refs: ['L-105'], params: {} }];
  const built = buildLototo(project, other, { generatedAt: AT, inputHash: doc.inputHash });
  const now = { ...built, appVersion: '0.2.0', outputHash: await outputHash(built) };
  const result = compareWithApproved(approved, now);
  assert.equal(result.state, 'changed');
  assert.deepEqual([result.from, result.to], ['0.1.0', '0.2.0']);
  assert.deepEqual(result.changes.isolationPoints, { added: [], removed: ['HV-102'] });
  assert.deepEqual(result.changes.issues.added, [{ code: 'W_OPEN_TO_ATMOSPHERE', refs: ['L-105'] }]);
  assert.deepEqual(result.changes.issues.removed, []);
});

test('compared with the approved LOTOTO: changed input lapses it (existing rule)', async () => {
  const approved = approvedFrom(await make(loadExample()));
  const project = loadExample();
  project.lines[0].medium = 'other';
  assert.equal(compareWithApproved(approved, await make(project)).state, 'inputChanged');
});
