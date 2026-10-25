import { readFileSync } from 'node:fs';

const readJson = (relative) => JSON.parse(readFileSync(new URL(relative, import.meta.url), 'utf8'));

export const schema = readJson('../../schema/project.schema.json');

export const messages = { nl: readJson('../../i18n/nl.json'), en: readJson('../../i18n/en.json') };
export const glossary = readJson('../../i18n/glossary.json');

// Fresh, independent copy on every call, so tests can mutate it freely.
export function loadExample() {
  return readJson('../../examples/unit-101.json');
}

export function errorCodes(issues) {
  return [...new Set(issues.filter((i) => i.severity === 'error').map((i) => i.code))].sort();
}
