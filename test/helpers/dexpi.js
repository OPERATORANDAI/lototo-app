// The official DEXPI example files in test/fixtures/dexpi (see the README there).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FIXTURES = fileURLToPath(new URL('../fixtures/dexpi/', import.meta.url));

// Paths relative to FIXTURES, e.g. '1.3/C01 DEXPI Reference P&ID/C01V04-VER.EX01.xml', sorted.
export function dexpiFixtures(prefix = '') {
  const walk = (dir) => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.xml$/i.test(name) ? [relative(FIXTURES, path).split(sep).join('/')] : [];
  });
  return walk(FIXTURES).filter((p) => p.startsWith(prefix)).sort();
}

export const readFixture = (path) => new Uint8Array(readFileSync(join(FIXTURES, path)));

export const C01 = '1.3/C01 DEXPI Reference P&ID/C01V04-VER.EX01.xml';
