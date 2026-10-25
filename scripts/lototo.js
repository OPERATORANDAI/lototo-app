// Development helper: print a draft LOTOTO as Markdown.
// Usage: node scripts/lototo.js <project.json> <target-id> [nl|en] [generated-at]
import { readFileSync } from 'node:fs';
import { generateLototo } from '../src/core/lototo.js';
import { renderLototoMarkdown } from '../src/core/lototo-render.js';
import { createTranslator } from '../src/i18n/i18n.js';

const [projectPath, targetId, language = 'nl', generatedAt = new Date().toISOString()] = process.argv.slice(2);
if (!projectPath || !targetId) {
  console.error('Usage: node scripts/lototo.js <project.json> <target-id> [nl|en] [generated-at]');
  process.exit(2);
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const root = new URL('../', import.meta.url);
const schema = readJson(new URL('schema/project.schema.json', root));
const t = createTranslator({
  messages: readJson(new URL(`i18n/${language}.json`, root)),
  glossary: readJson(new URL('i18n/glossary.json', root)),
  language,
});

const lototo = await generateLototo(readJson(projectPath), targetId, schema, { generatedAt });
process.stdout.write(renderLototoMarkdown(lototo, t));
process.exitCode = lototo.usable ? 0 : 1;
