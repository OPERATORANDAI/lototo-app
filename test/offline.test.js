// Offline use (CLAUDE.md step 8): the service worker's file list never drifts from the repository,
// one version everywhere, relative paths only (GitHub Pages sub-path), and saving across versions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareVersions, isVersion } from '../src/core/semver.js';
import { serviceWorkerMode } from '../src/ui/offline.js';
import { StorageError, isNewerVersion, saveRefusal, statusAfterSaveError } from '../src/ui/storage.js';
import { VERSION } from '../src/version.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const SW = read('sw.js');
// Code without its comments, so an explanation never trips a check.
const code = (text) => text.replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/\s.*$/gm, '');
const SW_CODE = code(SW);
const posix = (path) => path.split(sep).join('/');

function appFiles() {
  const list = /const APP_FILES = \[([\s\S]*?)\];/.exec(SW);
  assert.ok(list, 'APP_FILES not found in sw.js');
  return [...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

// Every file the page loads: index.html's references, the static import graph from the entry
// module, and the JSON files fetched by resources.js.
function filesTheAppNeeds() {
  const needed = new Set();
  const html = read('index.html');
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) if (!m[1].startsWith('data:')) needed.add(m[1]);
  const visit = (path) => {
    if (needed.has(path) && path !== 'src/ui/app.js') return;
    needed.add(path);
    const source = code(read(path));
    for (const m of source.matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s+'([^']+)'/g)) {
      visit(posix(normalize(join(dirname(path), m[1]))));
    }
    assert.ok(!/\bimport\s*\(/.test(source), `${path}: a dynamic import cannot be checked; list its file explicitly`);
  };
  visit('src/ui/app.js');
  for (const m of read('src/ui/resources.js').matchAll(/getJson\('([^']+)'\)/g)) needed.add(m[1]);
  return [...needed].sort();
}

function filesUnder(dir) {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(ROOT, path)).isDirectory() ? filesUnder(path) : [path];
  });
}

test('one version everywhere: package.json, the app and the service worker cache name', () => {
  const pkg = JSON.parse(read('package.json')).version;
  assert.ok(isVersion(pkg), `package.json version ${pkg}`);
  assert.equal(VERSION, pkg, 'src/version.js (run: node scripts/version.js <version>)');
  assert.equal(/const VERSION = '([^']*)'/.exec(SW)?.[1], pkg, 'sw.js (run: node scripts/version.js <version>)');
  assert.match(SW, /const CACHE_PREFIX = 'lototo-app-';/);
  assert.match(SW, /const CACHE = `\$\{CACHE_PREFIX\}v\$\{VERSION\}`;/, 'the cache is named after the version');
});

test('every file the app needs is in the service worker list', () => {
  const listed = new Set(appFiles());
  const missing = filesTheAppNeeds().filter((path) => !listed.has(path));
  assert.deepEqual(missing, [], 'add these to APP_FILES in sw.js');
});

test('every file in the list exists, and nothing is listed twice', () => {
  const files = appFiles();
  assert.deepEqual(files.filter((p) => p !== './' && !existsSync(join(ROOT, p))), [], 'listed but not in the repository');
  assert.equal(new Set(files).size, files.length);
  assert.ok(files.includes('./') && files.includes('index.html'), 'the start page under both of its addresses');
});

test('every file of the app folders is in the list, so nothing is forgotten offline', () => {
  const listed = new Set(appFiles());
  const all = ['css', 'examples', 'i18n', 'schema', 'src'].flatMap(filesUnder);
  assert.deepEqual(all.filter((path) => !listed.has(path)), [], 'add these to APP_FILES in sw.js');
});

test('only relative paths, so the app works from a GitHub Pages sub-path', () => {
  for (const path of appFiles()) {
    assert.ok(!path.startsWith('/') && !path.includes('://') && !path.includes('..'), path);
  }
  for (const m of read('index.html').matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(!m[1].startsWith('/'), m[1]);
  for (const path of filesUnder('src')) {
    const code = read(path);
    assert.ok(!/(?:fetch|register)\(\s*['"`]\//.test(code), `${path}: absolute path`);
  }
  assert.match(read('src/ui/offline.js'), /register\('sw\.js'\)/, 'the worker is registered relative to the page');
});

test('the service worker leaves project data alone and sends nothing out', () => {
  assert.ok(!/indexedDB/i.test(SW_CODE), 'no IndexedDB in the service worker');
  assert.ok(!/method\s*:/.test(SW_CODE), 'only plain GET requests');
  assert.match(SW, /request\.method !== 'GET'/);
  assert.match(SW, /startsWith\(self\.registration\.scope\)/, 'only requests inside its own scope');
  assert.match(SW, /name\.startsWith\(CACHE_PREFIX\) && name !== CACHE/, 'removes only its own old caches');
  assert.ok(!/skipWaiting\(\)\s*;?\s*\n\s*\}\);\s*\n\s*self\.addEventListener\('activate'/.test(SW));
  assert.match(SW, /event\.data\?\.type === 'SKIP_WAITING'\) self\.skipWaiting\(\)/, 'takes over only when asked');
});

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}

test('service worker on the published site; on localhost only after ?sw=on until ?sw=off', () => {
  const storage = memoryStorage();
  assert.deepEqual(serviceWorkerMode({ hostname: 'operatorandai.github.io', search: '' }, storage), { use: true, dev: false });
  assert.deepEqual(serviceWorkerMode({ hostname: 'localhost', search: '' }, storage), { use: false, dev: true });
  assert.deepEqual(serviceWorkerMode({ hostname: 'localhost', search: '?sw=on' }, storage), { use: true, dev: true });
  assert.deepEqual(serviceWorkerMode({ hostname: '127.0.0.1', search: '' }, storage), { use: true, dev: true }, 'remembered');
  assert.deepEqual(serviceWorkerMode({ hostname: 'localhost', search: '?sw=off' }, storage), { use: false, dev: true });
  assert.deepEqual(serviceWorkerMode({ hostname: 'localhost', search: '' }, storage), { use: false, dev: true });
});

test('versions compare by number, not as text; something that is not a version is refused', () => {
  assert.ok(compareVersions('0.10.0', '0.9.9') > 0);
  assert.ok(compareVersions('0.1.0', '0.1.1') < 0);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
  assert.throws(() => compareVersions('1.2', '1.2.0'), /Not a version/);
});

test('a tab of an older version never saves over a project a newer version saved, not even when forced', () => {
  const record = (revision, appVersion) => ({ project: {}, revision, ...(appVersion ? { appVersion } : {}) });
  assert.equal(saveRefusal(record(3, '0.1.0'), 3, { version: '0.1.0' }), null);
  assert.equal(saveRefusal(record(3, '0.2.0'), 3, { version: '0.1.0' }), 'newerVersion');
  assert.equal(saveRefusal(record(3, '0.2.0'), 2, { version: '0.1.0', force: true }), 'newerVersion');
  assert.equal(saveRefusal(record(3, '0.1.0'), 3, { version: '0.2.0' }), null, 'a newer version saves over an older one');
  assert.equal(saveRefusal(record(4, '0.1.0'), 3, { version: '0.1.0' }), 'conflict', 'another tab saved in between');
  assert.equal(saveRefusal(record(4, '0.1.0'), 3, { version: '0.1.0', force: true }), null);
  assert.equal(saveRefusal(record(3), 3, { version: '0.1.0' }), null, 'saved before versions were recorded');
  assert.equal(saveRefusal(null, 0, { version: '0.1.0' }), null, 'nothing stored yet');
  assert.equal(isNewerVersion(record(1, 'garbage'), '0.1.0'), true, 'an unreadable version is never overwritten');
});

test('a save refused because a newer version saved stops saving with its own explanation, not as a failed write', () => {
  assert.equal(statusAfterSaveError(new StorageError('newerVersion')), 'newerVersion');
  assert.equal(statusAfterSaveError(new StorageError('conflict')), 'conflict');
  assert.equal(statusAfterSaveError(new StorageError('writeFailed', new Error('disk full'))), 'writeFailed');
  assert.equal(statusAfterSaveError(new Error('anything else')), 'writeFailed');
  // Both refusals stop saving and offer export and reload (src/ui/app.js).
  const app = readFileSync(join(ROOT, 'src/ui/app.js'), 'utf8');
  assert.ok(app.includes(`const SAVING_STOPPED = new Set(['unavailable', 'readFailed', 'invalid', 'conflict', 'newerVersion']);`));
  assert.ok(app.includes(`status === 'conflict' || status === 'newerVersion' ? { label: t('ui.storage.reload')`));
  assert.ok(app.includes(`{ label: t('ui.menu.export'), secondary: true, onclick: openExportDialog }`));
  assert.ok(app.includes('setStorage(statusAfterSaveError(error), error.reason);'));
});
