// Offline use (CLAUDE.md step 8): registers the service worker (sw.js) and tells the page what the
// header should show. A new version never takes over by itself: it waits until the user chooses
// to reload (applyUpdate), and the page refuses that while there are unsaved changes.
// On the development server (localhost) the service worker is off, so it never serves stale files
// while working; ?sw=on switches it on to test offline use, ?sw=off switches it off again.

const DEV_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const DEV_KEY = 'lototo.devServiceWorker';
const CACHE_PREFIX = 'lototo-app-';
const UPDATE_CHECK_MS = 60 * 60 * 1000;

// Whether to use the service worker here: always on a published site; on localhost only after
// ?sw=on (remembered in this browser until ?sw=off). Pure, for the tests.
export function serviceWorkerMode(location, storage) {
  if (!DEV_HOSTS.has(location.hostname)) return { use: true, dev: false };
  const asked = new URLSearchParams(location.search).get('sw');
  if (asked === 'on') storage.setItem(DEV_KEY, 'on');
  if (asked === 'off') storage.removeItem(DEV_KEY);
  return { use: storage.getItem(DEV_KEY) === 'on', dev: true };
}

// state: supported, dev (localhost), active (a service worker controls this page, so the app is
// stored for offline use), updateReady (a new version waits), online, devTest (localhost with ?sw=on).
export function startOffline({ onChange }) {
  const state = { supported: 'serviceWorker' in navigator, dev: false, devTest: false, active: false, updateReady: false, online: navigator.onLine };
  const changed = () => onChange({ ...state });
  let registration = null;
  let reloadRequested = false;

  window.addEventListener('online', () => {
    state.online = true;
    registration?.update().catch(() => {});
    changed();
  });
  window.addEventListener('offline', () => { state.online = false; changed(); });
  if (!state.supported) return { state: () => ({ ...state }), applyUpdate: () => window.location.reload() };

  let mode;
  try {
    mode = serviceWorkerMode(window.location, window.localStorage);
  } catch {
    mode = { use: !DEV_HOSTS.has(window.location.hostname), dev: DEV_HOSTS.has(window.location.hostname) };
  }
  state.dev = mode.dev;
  state.devTest = mode.dev && mode.use;
  const container = navigator.serviceWorker;
  state.active = Boolean(container.controller);
  let hadController = state.active;

  container.addEventListener('controllerchange', () => {
    // The user chose to reload: the new version is active now.
    if (reloadRequested) {
      window.location.reload();
      return;
    }
    // The first install took control of this page: it is stored for offline use now. A later
    // change means another tab switched to a new version: this tab still runs the old one.
    if (hadController) state.updateReady = true;
    hadController = true;
    state.active = true;
    changed();
  });

  if (!mode.use) {
    // Development without the service worker: remove one left from an offline test.
    container.getRegistrations()
      .then((registrations) => Promise.all(registrations.map((r) => r.unregister())))
      .then(() => caches.keys())
      .then((names) => Promise.all(names.filter((n) => n.startsWith(CACHE_PREFIX)).map((n) => caches.delete(n))))
      .catch((error) => console.error('Removing the service worker failed:', error));
    state.active = false;
    changed();
    return { state: () => ({ ...state }), applyUpdate: () => window.location.reload() };
  }

  const watch = (worker) => {
    if (!worker) return;
    const check = () => {
      if (worker.state === 'installed' && container.controller) {
        state.updateReady = true;
        changed();
      }
    };
    worker.addEventListener('statechange', check);
    check();
  };

  container.register('sw.js').then((reg) => {
    registration = reg;
    watch(reg.waiting);
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    setInterval(() => { if (navigator.onLine) reg.update().catch(() => {}); }, UPDATE_CHECK_MS);
  }).catch((error) => {
    // Never silent: without the service worker the header does not claim offline use.
    console.error('The service worker could not be registered:', error);
    changed();
  });

  return {
    state: () => ({ ...state }),
    // Activates the waiting version and reloads once it is active; when another tab already
    // switched, only reloads. The caller checks for unsaved changes first.
    applyUpdate() {
      const waiting = registration?.waiting;
      if (!waiting) {
        window.location.reload();
        return;
      }
      reloadRequested = true;
      waiting.postMessage({ type: 'SKIP_WAITING' });
    },
  };
}
