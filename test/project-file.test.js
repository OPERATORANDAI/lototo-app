import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyDrawingFiles } from '../src/core/drawing-file.js';
import { inputHash } from '../src/core/hash.js';
import {
  ProjectFileError, checkProjectData, hasDrawingData, parseProjectFile, projectFileName, serializeProject,
} from '../src/core/project-file.js';
import { formatIssue } from '../src/core/lototo-render.js';
import { createTranslator } from '../src/i18n/i18n.js';
import { glossary, loadExample, messages, schema } from './helpers/project.js';
import { TEST_DRAWING_FILE } from './helpers/variants.js';

const withDrawing = () => {
  const project = loadExample();
  project.drawings[0].file = { ...TEST_DRAWING_FILE };
  return project;
};
const refusal = (fn) => {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof ProjectFileError, error.message);
    return { code: error.code, params: error.params };
  }
  assert.fail('expected a ProjectFileError');
};

test('export and import give back the same project, drawing included by default', async () => {
  const project = withDrawing();
  const text = serializeProject(project);
  assert.ok(text.endsWith('\n'));
  assert.deepEqual(parseProjectFile(text, schema), project);
  assert.equal(hasDrawingData(project), true);
  assert.deepEqual(await verifyDrawingFiles(parseProjectFile(text, schema)), []);
});

test('"leave out the drawing": content gone, name, type, size and SHA-256 kept, same input hash', async () => {
  const project = withDrawing();
  const before = structuredClone(project);
  const imported = parseProjectFile(serializeProject(project, { omitDrawingFiles: true }), schema);
  assert.deepEqual(project, before, 'the project itself is not changed');
  const { data, ...kept } = TEST_DRAWING_FILE;
  assert.deepEqual(imported.drawings[0].file, kept);
  assert.equal(hasDrawingData(imported), false);
  assert.equal(await inputHash(imported), await inputHash(project), 'an approval stays valid');
  assert.deepEqual((await verifyDrawingFiles(imported)).map((i) => i.code), ['I_DRAWING_FILE_NOT_INCLUDED']);
  // Without any drawing file the option changes nothing.
  assert.equal(serializeProject(loadExample(), { omitDrawingFiles: true }), serializeProject(loadExample()));
});

test('a file that is not JSON, not a project file or of another version is refused with the reason', () => {
  const notJson = refusal(() => parseProjectFile('{"schemaVersion": 1,', schema));
  assert.equal(notJson.code, 'notJson');
  assert.ok(notJson.params.message.length > 0);
  for (const text of ['[]', '{}', '"text"', 'null', '{"name": "unit"}']) {
    assert.equal(refusal(() => parseProjectFile(text, schema)).code, 'notProject', text);
  }
  assert.deepEqual(refusal(() => parseProjectFile('{"schemaVersion": 2}', schema)), { code: 'version', params: { version: '2' } });
});

test('a project file that does not match the schema is refused, listing the problems', () => {
  const project = loadExample();
  project.valves[0].colour = 'red';
  project.lines = 'none';
  const { code, params } = refusal(() => checkProjectData(project, schema));
  assert.equal(code, 'schema');
  assert.ok(params.issues.length >= 2 && params.issues.length <= 5);
  assert.ok(params.issues.every((i) => i.code === 'E_SCHEMA' && i.severity === 'error'));
  assert.ok(params.issues.some((i) => i.params.path.startsWith('/valves/0')));
  assert.ok(params.issues.some((i) => i.params.path === '/lines'));
  assert.equal(params.more, 0);
  const t = createTranslator({ messages: messages.nl, glossary, language: 'nl' });
  const texts = params.issues.map((i) => formatIssue(i, { labels: {} }, t).message);
  assert.ok(texts.includes('Het projectbestand is niet geldig bij /valves/0/colour: een gegeven dat hier niet thuishoort. Het bestand is beschadigd of met een ander programma gemaakt.'), texts.join(' | '));
  assert.ok(texts.includes('Het projectbestand is niet geldig bij /lines: verkeerde soort waarde (bv. tekst in plaats van een lijst). Het bestand is beschadigd of met een ander programma gemaakt.'), texts.join(' | '));
  const root = refusal(() => checkProjectData({ schemaVersion: 1 }, schema)).params.issues[0];
  assert.match(formatIssue(root, { labels: {} }, t).message, /geldig bij \/[a-z]+: een verplicht gegeven ontbreekt\./);

  const many = loadExample();
  for (const valve of many.valves) valve.colour = 'red';
  const counted = refusal(() => checkProjectData(many, schema)).params;
  assert.equal(counted.issues.length, 5);
  assert.equal(counted.more, many.valves.length - 5);
});

test('incomplete work that matches the schema is accepted; the Check step reports the rest', () => {
  const project = loadExample();
  delete project.drawings[0].revision;
  project.lines.push({ id: 'L-199', from: 'P-101', to: 'NOWHERE', drawing: 'PID-101' });
  assert.equal(checkProjectData(project, schema), project);
});

test('export file name: project name and local date', () => {
  const at = new Date(2026, 9, 26, 23, 30);
  assert.equal(projectFileName(loadExample(), at), 'Example-unit-101-2026-10-26.json');
  assert.equal(projectFileName({ project: { name: ' Unit 7 / Ammoniak & koeling ' } }, at), 'Unit-7-Ammoniak-koeling-2026-10-26.json');
  assert.equal(projectFileName({ project: { name: '///' } }, at), 'project-2026-10-26.json');
});
