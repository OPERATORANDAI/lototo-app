import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToBytes, bytesToBase64, describeUpload, detectFileKind, suggestDrawingNumber, verifyDrawingFiles,
} from '../src/core/drawing-file.js';
import { sha256HexBytes } from '../src/core/hash.js';
import { generateLototo } from '../src/core/lototo.js';
import { renderLototoMarkdown } from '../src/core/lototo-render.js';
import { createTranslator } from '../src/i18n/i18n.js';
import { errorCodes, glossary, loadExample, messages, schema } from './helpers/project.js';
import { DRAWING_FILE_VARIANTS, TEST_DRAWING_FILE } from './helpers/variants.js';

const AT = '2026-10-25T14:00:00Z';
const bytes = (...values) => Uint8Array.from(values);
const text = (s) => new TextEncoder().encode(s);
const tNl = createTranslator({ messages: messages.nl, glossary, language: 'nl' });

test('file kind comes from the content, not from the name', () => {
  assert.deepEqual(detectFileKind(text('%PDF-1.7\n...')), { kind: 'drawing', mediaType: 'application/pdf' });
  assert.deepEqual(detectFileKind(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1)), { kind: 'drawing', mediaType: 'image/png' });
  assert.deepEqual(detectFileKind(bytes(0xff, 0xd8, 0xff, 0xe0)), { kind: 'drawing', mediaType: 'image/jpeg' });
  assert.deepEqual(detectFileKind(text('<?xml version="1.0"?><PlantModel/>')), { kind: 'xml', mediaType: 'application/xml' });
  assert.equal(detectFileKind(bytes(0xef, 0xbb, 0xbf, 0x0a, 0x20, 0x3c, 0x50)).kind, 'xml', 'UTF-8 BOM and white space');
  assert.equal(detectFileKind(bytes(0xff, 0xfe, 0x3c, 0x00)).kind, 'xml', 'UTF-16 LE');
  for (const unknown of [text('PK\u0003\u0004 zip'), text('GIF89a'), text('plain text'), bytes(), text('%PDF')]) {
    assert.deepEqual(detectFileKind(unknown), { kind: 'unknown', mediaType: null });
  }
});

test('drawing number proposed from the file name: folder and extension removed', () => {
  assert.equal(suggestDrawingNumber('PID-101-001.pdf'), 'PID-101-001');
  assert.equal(suggestDrawingNumber('C:\\scans\\PID 101  sheet 2.final.PNG'), 'PID 101 sheet 2.final');
  assert.equal(suggestDrawingNumber('/tmp/PID-7'), 'PID-7');
  assert.equal(suggestDrawingNumber('.pdf'), null);
  assert.equal(suggestDrawingNumber(''), null);
});

test('describing an upload: drawing gets name, type, size, SHA-256 and content; other kinds get no file', async () => {
  const pdf = text('%PDF-1.4\nbody');
  const result = await describeUpload('PID-101-001.pdf', pdf);
  assert.deepEqual(result, {
    kind: 'drawing',
    mediaType: 'application/pdf',
    file: {
      name: 'PID-101-001.pdf', mediaType: 'application/pdf', size: pdf.length,
      sha256: await sha256HexBytes(pdf), data: bytesToBase64(pdf),
    },
    suggestedNumber: 'PID-101-001',
  });
  assert.deepEqual(await describeUpload('model.xml', text('<PlantModel/>')),
    { kind: 'xml', mediaType: 'application/xml', file: null, suggestedNumber: null });
  assert.deepEqual(await describeUpload('notes.txt', text('hello')),
    { kind: 'unknown', mediaType: null, file: null, suggestedNumber: null });
});

test('SHA-256 of bytes: known vector', async () => {
  assert.equal(await sha256HexBytes(text('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('base64 round trip, also for large files; invalid base64 is rejected, not repaired', () => {
  const big = new Uint8Array(200_000).map((_, i) => (i * 31) % 256);
  assert.deepEqual(base64ToBytes(bytesToBase64(big)), big);
  assert.deepEqual(base64ToBytes(''), new Uint8Array());
  for (const bad of ['abc', 'ab c', 'a===', '====', 'ab!=', 'YWJj\n', 42, undefined]) assert.equal(base64ToBytes(bad), null, String(bad));
});

test('a drawing without file has no file issues; the sample unit has none', async () => {
  assert.deepEqual(await verifyDrawingFiles(loadExample()), []);
});

test('a mismatch names the field, the recorded and the actual value', async () => {
  const project = loadExample();
  project.drawings[0].file = { ...TEST_DRAWING_FILE, size: 1 };
  assert.deepEqual(await verifyDrawingFiles(project), [{
    severity: 'error', code: 'E_DRAWING_FILE_MISMATCH', refs: ['PID-101'],
    params: { name: 'PID-101-001.pdf', field: 'size', recorded: 1, actual: TEST_DRAWING_FILE.size },
  }]);
});

test('the drawing file passes the schema; a malformed hash or type does not', async () => {
  const { validateProject } = await import('../src/core/validate.js');
  const project = loadExample();
  project.drawings[0].file = { ...TEST_DRAWING_FILE };
  project.drawings[0].numberFromFileName = false;
  assert.deepEqual(validateProject(project, schema), []);
  for (const change of [{ sha256: 'ABC' }, { mediaType: 'image/svg+xml' }, { size: 1.5 }, { name: '' }]) {
    const broken = loadExample();
    broken.drawings[0].file = { ...TEST_DRAWING_FILE, ...change };
    assert.deepEqual(errorCodes(validateProject(broken, schema)), ['E_SCHEMA'], JSON.stringify(change));
  }
});

// ---------- Variant catalogue ----------

for (const variant of DRAWING_FILE_VARIANTS) {
  test(`${variant.id}: ${variant.description}`, async () => {
    const project = loadExample();
    variant.apply(project);
    const lototo = await generateLototo(project, variant.target, schema, { generatedAt: AT });
    const issues = lototo.issueGroups.flatMap((g) => [g.main, ...g.related]);
    if (variant.expect.refused) {
      assert.equal(lototo.refused, true);
      assert.equal(lototo.usable, false);
      assert.equal(lototo.isolationPoints, undefined, 'a refusal must not carry an isolation list');
      assert.deepEqual(errorCodes(issues), [...variant.expect.refused].sort());
      return;
    }
    assert.equal(lototo.usable, true, JSON.stringify(issues));
    const fileInfos = issues.filter((i) => i.code.startsWith('I_DRAWING_FILE')).map((i) => i.code);
    assert.deepEqual(fileInfos, variant.expect.infos);
  });
}

test('the LOTOTO shows the drawing file name and SHA-256 with the drawing data, never its content', async () => {
  const project = loadExample();
  project.drawings[0].file = { ...TEST_DRAWING_FILE };
  const lototo = await generateLototo(project, 'P-101', schema, { generatedAt: AT });
  assert.deepEqual(lototo.drawings[0].file, {
    name: 'PID-101-001.pdf', mediaType: 'application/pdf', sha256: TEST_DRAWING_FILE.sha256, included: true,
  });
  const markdown = renderLototoMarkdown(lototo, tNl, { timeZone: 'Europe/Amsterdam' });
  assert.match(markdown, new RegExp(`- PID-101-001 rev\\. C van 14-09-2026 — as-built geverifieerd door Demo Verifier op 20-09-2026; bestand PID-101-001\\.pdf, SHA-256 ${TEST_DRAWING_FILE.sha256}\n`));
  assert.ok(!markdown.includes(TEST_DRAWING_FILE.data));

  delete project.drawings[0].file.data;
  const without = renderLototoMarkdown(await generateLototo(project, 'P-101', schema, { generatedAt: AT }), tNl);
  assert.match(without, /SHA-256 [0-9a-f]{64} \(tekening niet in dit projectbestand\)/);
  assert.match(without, /\*\*INFO\*\* — Tekeningbestand PID-101-001\.pdf bij PID-101-001 zit niet in dit projectbestand/);
});
