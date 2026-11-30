// Sets the app version in every place that carries it: package.json (the source), src/version.js
// (shown on every LOTOTO) and sw.js (a changed service worker is how browsers find a new version).
// No build step: it only edits these three files. test/offline.test.js checks they agree.
// Usage: node scripts/version.js 0.2.0     (without an argument: shows the current versions)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isVersion } from '../src/core/semver.js';

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const FILES = {
  'package.json': /("version":\s*")([^"]*)(")/,
  'src/version.js': /(export const VERSION = ')([^']*)(')/,
  'sw.js': /(const VERSION = ')([^']*)(')/,
};

const next = process.argv[2];
if (next !== undefined && !isVersion(next)) {
  console.error(`Not a version (MAJOR.MINOR.PATCH): ${next}`);
  process.exit(1);
}
for (const [path, pattern] of Object.entries(FILES)) {
  const text = readFileSync(root(path), 'utf8');
  const match = pattern.exec(text);
  if (!match) {
    console.error(`${path}: version not found`);
    process.exit(1);
  }
  if (next === undefined) {
    console.log(`${path}: ${match[2]}`);
    continue;
  }
  writeFileSync(root(path), text.replace(pattern, `$1${next}$3`));
  console.log(`${path}: ${match[2]} -> ${next}`);
}
