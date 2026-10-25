// Translation without hardcoded text. Sentences live in i18n/<lang>.json; technical terms live
// in i18n/glossary.json (one entry per term, all languages side by side) and are addressed as
// "term.<key>". Parameters are inserted verbatim, so tags are never translated.
//
// A missing key or parameter throws: a safety document must never show a silent gap.

export const SUPPORTED_LANGUAGES = Object.freeze(['nl', 'en']);
const TERM_PREFIX = 'term.';

export function createTranslator({ messages, glossary, language }) {
  if (!SUPPORTED_LANGUAGES.includes(language)) throw new Error(`Unsupported language: ${language}`);
  const lookup = (key) =>
    key.startsWith(TERM_PREFIX) ? glossary[key.slice(TERM_PREFIX.length)]?.[language] : messages[key];

  const t = (key, params = {}) => {
    const template = lookup(key);
    if (typeof template !== 'string') throw new Error(`Missing translation "${key}" for language "${language}"`);
    return template.replace(/\{(\w+)\}/g, (_, name) => {
      if (!Object.hasOwn(params, name)) throw new Error(`Missing parameter "${name}" for "${key}"`);
      return String(params[name]);
    });
  };
  t.has = (key) => typeof lookup(key) === 'string';
  t.language = language;
  return t;
}

// First supported language in the user's preference list (e.g. navigator.languages).
export function pickLanguage(preferred, fallback = 'en') {
  for (const tag of preferred ?? []) {
    const base = String(tag).toLowerCase().split('-')[0];
    if (SUPPORTED_LANGUAGES.includes(base)) return base;
  }
  return fallback;
}
