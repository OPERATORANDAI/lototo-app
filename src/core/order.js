// Deterministic ordering. Plain code-unit comparison, never locale-dependent, so output is
// identical across browsers, Node versions and user locales.

export function compareStrings(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
