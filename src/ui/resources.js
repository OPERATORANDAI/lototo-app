// Loads the static resources the app needs: schema, texts, glossary and the sample unit.
// Paths are relative to index.html, so the app also works from a GitHub Pages sub-path.

async function getJson(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

export async function loadResources() {
  const [schema, glossary, nl, en, example] = await Promise.all([
    getJson('schema/project.schema.json'),
    getJson('i18n/glossary.json'),
    getJson('i18n/nl.json'),
    getJson('i18n/en.json'),
    getJson('examples/unit-101.json'),
  ]);
  return { schema, glossary, messages: { nl, en }, example };
}
