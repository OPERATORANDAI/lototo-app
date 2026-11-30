// Comparison of app versions "MAJOR.MINOR.PATCH" (CLAUDE.md "Versiebeleid").

const PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;

export function isVersion(value) {
  return typeof value === 'string' && PATTERN.test(value);
}

// Negative when a is older than b, 0 when equal, positive when newer. A value that is not a
// version throws: never guess which of two versions is newer.
export function compareVersions(a, b) {
  const parse = (v) => {
    const m = PATTERN.exec(String(v));
    if (!m) throw new Error(`Not a version: ${v}`);
    return m.slice(1).map(Number);
  };
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}
