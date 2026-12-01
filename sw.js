// Service worker (CLAUDE.md step 8): the app works without a network after it was loaded once.
// - Install: every file of the app is fetched past the HTTP cache and stored in a cache named
//   after this version. The install fails (and is tried again later) when src/version.js does
//   not carry this version, so a cache never holds a mix of two versions, e.g. during a deploy.
// - A new version waits: it never takes over by itself. The page shows "new version available"
//   and asks this worker to take over (SKIP_WAITING) only when the user chooses to reload.
// - Activate: older caches of this app are removed; caches of other apps on the origin stay.
// - Fetch: GET requests inside the scope come from the cache; anything else goes to the network
//   untouched. Project data lives in IndexedDB: this worker never reads it and sends nothing out.
// All paths are relative to this file, so the app also works from a sub-path such as
// https://operatorandai.github.io/lototo-app/ (scope /lototo-app/).
// The version is kept equal to package.json by `node scripts/version.js <version>`.
const VERSION = '0.5.0';
const CACHE_PREFIX = 'lototo-app-';
const CACHE = `${CACHE_PREFIX}v${VERSION}`;

// Every file the app needs. test/offline.test.js fails when one is missing or does not exist.
const APP_FILES = [
  './',
  'index.html',
  'css/app.css',
  'examples/unit-101.json',
  'i18n/en.json',
  'i18n/glossary.json',
  'i18n/nl.json',
  'schema/project.schema.json',
  'src/core/branch.js',
  'src/core/completeness.js',
  'src/core/dexpi-classes.js',
  'src/core/dexpi-import.js',
  'src/core/dexpi-model.js',
  'src/core/dexpi-proteus.js',
  'src/core/dexpi.js',
  'src/core/drawing-file.js',
  'src/core/edit.js',
  'src/core/findings.js',
  'src/core/format.js',
  'src/core/graph.js',
  'src/core/hash.js',
  'src/core/isolation.js',
  'src/core/issues.js',
  'src/core/lototo-card.js',
  'src/core/lototo-render.js',
  'src/core/lototo.js',
  'src/core/model.js',
  'src/core/order.js',
  'src/core/project-file.js',
  'src/core/readiness.js',
  'src/core/schema-check.js',
  'src/core/semver.js',
  'src/core/validate.js',
  'src/core/valve-rules.js',
  'src/core/xml.js',
  'src/i18n/i18n.js',
  'src/ui/app.js',
  'src/ui/check-view.js',
  'src/ui/details.js',
  'src/ui/diagram.js',
  'src/ui/documents.js',
  'src/ui/dom.js',
  'src/ui/findings-view.js',
  'src/ui/fixes.js',
  'src/ui/form.js',
  'src/ui/icons.js',
  'src/ui/layout.js',
  'src/ui/lototo-card.js',
  'src/ui/lototo-step.js',
  'src/ui/offline.js',
  'src/ui/pid-entry.js',
  'src/ui/resources.js',
  'src/ui/storage.js',
  'src/ui/viewport.js',
  'src/version.js',
];

const urlOf = (path) => new URL(path, self.location).href;

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
});

// Each file is read as soon as it arrives: a response whose body is left unread keeps its
// connection busy, and with "no-store" responses the browser then stops sending requests and the
// install hangs. A request that does not finish in time fails the install (tried again later).
const FETCH_TIMEOUT_MS = 30000;

async function fetchFile(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(urlOf(path), { cache: 'reload', signal: controller.signal });
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    const body = await response.blob();
    return [urlOf(path), new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers })];
  } catch (error) {
    throw new Error(`${path}: ${error.name === 'AbortError' ? 'no answer in time' : error.message}`);
  } finally {
    clearTimeout(timer);
  }
}

async function precache() {
  try {
    const responses = await Promise.all(APP_FILES.map(fetchFile));
    const versionFile = responses.find(([url]) => url === urlOf('src/version.js'))[1];
    const found = /VERSION\s*=\s*'([^']*)'/.exec(await versionFile.clone().text())?.[1];
    if (found !== VERSION) throw new Error(`src/version.js has version ${found}, this service worker ${VERSION}`);
    const cache = await caches.open(CACHE);
    await Promise.all(responses.map(([url, response]) => cache.put(url, response)));
  } catch (error) {
    // Never keep half a cache: the install fails and the browser tries again later.
    await caches.delete(CACHE);
    console.error(`LOTOTO ${VERSION}: offline copy not stored:`, error);
    throw error;
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(CACHE_PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(fromCache(request));
});

async function fromCache(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(request, { ignoreSearch: true })) ?? fetch(request);
}
