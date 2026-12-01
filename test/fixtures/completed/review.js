// Writes the LOTOTOs of the completed C01 project as Markdown in Dutch, one file per equipment,
// to test/fixtures/completed/review/, for review by an operator (practical test part A).
// Usage: node test/fixtures/completed/review.js
// Fixed generation time and time zone, so the files only change when the outcome changes.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { generateLototo } from '../../../src/core/lototo.js';
import { renderLototoMarkdown } from '../../../src/core/lototo-render.js';
import { createTranslator } from '../../../src/i18n/i18n.js';
import { C01, readFixture } from '../../helpers/dexpi.js';
import { glossary, messages, schema } from '../../helpers/project.js';
import { completedC01 } from './c01-completion.js';

export const GENERATED_AT = '2026-12-01T12:00:00.000Z';
const dir = new URL('./review/', import.meta.url);

export async function reviewLototos() {
  const project = await completedC01(readFixture(C01));
  const t = createTranslator({ messages: messages.nl, glossary, language: 'nl' });
  const result = [];
  for (const equipment of [...project.equipment].sort((a, b) => a.id.localeCompare(b.id))) {
    const doc = await generateLototo(project, equipment.id, schema, { generatedAt: GENERATED_AT });
    result.push({ id: equipment.id, doc, markdown: renderLototoMarkdown(doc, t, { timeZone: 'Europe/Amsterdam' }) });
  }
  return { project, lototos: result };
}

if (import.meta.url === `file:///${process.argv[1].replaceAll('\\', '/').replace(/^\//, '')}`) {
  const { lototos } = await reviewLototos();
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) if (name.endsWith('.md')) rmSync(new URL(name, dir));
  for (const { id, doc, markdown } of lototos) {
    writeFileSync(new URL(`LOTOTO-${id}.md`, dir), markdown);
    const points = doc.isolationPoints?.length ?? 0;
    console.log(`${id}: usable=${doc.usable} isolation points=${points} sections=${doc.sections?.length ?? 0}`);
  }
}
