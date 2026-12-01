// Point 4 of "Ter bevestiging (beperkingen)", decided by the user 2026-12-01: the revision,
// revision date and as-built verification that the regression baseline fills in for DEXPI examples
// exist only in the test, visibly marked as test data, and the app never fills them in itself when
// it reads a DEXPI file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareDexpiImport } from '../src/core/dexpi-import.js';
import { DexpiError } from '../src/core/dexpi.js';
import { emptyProject } from '../src/core/edit.js';
import { generateLototo } from '../src/core/lototo.js';
import { renderLototoMarkdown } from '../src/core/lototo-render.js';
import { createTranslator } from '../src/i18n/i18n.js';
import { TEST_MARK, TEST_REVISION, TEST_SIGNED_DRAWING, dexpiProject } from './helpers/baseline.js';
import { C01, dexpiFixtures, readFixture } from './helpers/dexpi.js';
import { glossary, messages, schema } from './helpers/project.js';

const SIGN_FIELDS = ['revisionDate', 'asBuiltVerifiedBy', 'asBuiltVerifiedOn'];

test('the baseline test data is marked as such', () => {
  assert.equal(TEST_MARK, 'TEST – niet echt');
  assert.equal(TEST_SIGNED_DRAWING.asBuiltVerifiedBy, TEST_MARK);
  assert.ok(TEST_REVISION.startsWith(TEST_MARK));
});

test('reading a DEXPI file never fills in revision date or as-built; a revision only as written in the file', async () => {
  let imported = 0;
  for (const path of dexpiFixtures()) {
    const bytes = readFixture(path);
    let project;
    try {
      ({ project } = await prepareDexpiImport(emptyProject('Test'), path.split('/').pop(), bytes));
    } catch (error) {
      if (error instanceof DexpiError) continue;
      throw error;
    }
    imported++;
    const xml = new TextDecoder().decode(bytes);
    for (const drawing of project.drawings) {
      for (const field of SIGN_FIELDS) assert.equal(drawing[field], undefined, `${path}: ${field}`);
      if (drawing.revision !== undefined) assert.ok(xml.includes(drawing.revision), `${path}: revision ${drawing.revision} not in the file`);
    }
    assert.ok(!JSON.stringify(project).includes(TEST_MARK), `${path}: test data in the imported project`);
  }
  assert.ok(imported >= 45, `imported ${imported} files`);
});

test('the test data does not occur in the app itself', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const walk = (dir) => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
  const appFiles = [...walk(join(root, 'src')), ...walk(join(root, 'i18n')), ...walk(join(root, 'schema')), join(root, 'index.html'), join(root, 'sw.js')];
  for (const file of appFiles) {
    const text = readFileSync(file, 'utf8');
    assert.ok(!text.includes(TEST_MARK) && !text.includes('niet echt'), file);
  }
});

test('a LOTOTO of a baseline DEXPI project shows the test marking where the as-built verification stands', async () => {
  const { project } = await dexpiProject(C01);
  for (const drawing of project.drawings) assert.equal(drawing.asBuiltVerifiedBy, TEST_MARK);
  const doc = await generateLototo(project, 'H1007', schema, { generatedAt: '2026-12-01T12:00:00Z' });
  const t = createTranslator({ messages: messages.nl, glossary, language: 'nl' });
  assert.ok(renderLototoMarkdown(doc, t).includes(TEST_MARK));
});
