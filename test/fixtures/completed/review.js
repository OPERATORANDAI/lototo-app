// Writes the LOTOTOs of the completed C01 project as Markdown in Dutch, one file per equipment,
// to test/fixtures/completed/review/, for review by an operator (practical test part A), and the
// completed project as a project file the app opens ("Openen uit bestand…"):
// test/fixtures/completed/c01-completed.json (with the drawing image and the DEXPI file).
// Neither is part of the regression baseline.
// Usage: node test/fixtures/completed/review.js
// Fixed generation time and time zone, so the files only change when the outcome changes.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { generateLototo } from '../../../src/core/lototo.js';
import { renderLototoMarkdown } from '../../../src/core/lototo-render.js';
import { serializeProject } from '../../../src/core/project-file.js';
import { createTranslator } from '../../../src/i18n/i18n.js';
import { C01, readFixture } from '../../helpers/dexpi.js';
import { glossary, messages, schema } from '../../helpers/project.js';
import { DRAWING_IMAGE_NAME, completedC01 } from './c01-completion.js';

export const GENERATED_AT = '2026-12-01T12:00:00.000Z';
const dir = new URL('./review/', import.meta.url);
export const PROJECT_FILE = new URL('./c01-completed.json', import.meta.url);

export const loadCompletedC01 = () =>
  completedC01(readFixture(C01), { drawingImage: new Uint8Array(readFileSync(new URL(`./${DRAWING_IMAGE_NAME}`, import.meta.url))) });

export async function reviewLototos() {
  const project = await loadCompletedC01();
  const t = createTranslator({ messages: messages.nl, glossary, language: 'nl' });
  const result = [];
  for (const equipment of [...project.equipment].sort((a, b) => a.id.localeCompare(b.id))) {
    const doc = await generateLototo(project, equipment.id, schema, { generatedAt: GENERATED_AT });
    result.push({ id: equipment.id, doc, markdown: renderLototoMarkdown(doc, t, { timeZone: 'Europe/Amsterdam' }) });
  }
  return { project, lototos: result };
}

if (import.meta.url === `file:///${process.argv[1].replaceAll('\\', '/').replace(/^\//, '')}`) {
  const { project, lototos } = await reviewLototos();
  writeFileSync(PROJECT_FILE, serializeProject(project));
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) if (/^LOTOTO-.*\.md$/.test(name)) rmSync(new URL(name, dir));
  for (const { id, doc, markdown } of lototos) {
    writeFileSync(new URL(`LOTOTO-${id}.md`, dir), markdown);
    const points = doc.isolationPoints?.length ?? 0;
    console.log(`${id}: usable=${doc.usable} isolation points=${points} sections=${doc.sections?.length ?? 0}`);
  }
}
