// Browser storage of the current project (CLAUDE.md step 6): IndexedDB, only in this browser on
// this computer; nothing leaves the browser. Every save checks that no other tab or window has
// saved in between (a revision number), so one tab never silently overwrites the work of another.
// Every record also carries the app version that saved it: a tab running an older version never
// saves over a project that a newer version saved (CLAUDE.md step 8), not even when forced.
import { compareVersions, isVersion } from '../core/semver.js';
import { VERSION } from '../version.js';

// Kept for compatibility with projects already stored in browsers; do not rename.
const DB_NAME = 'lototo-sop-app';
const DB_VERSION = 1;
const STORE = 'projects';
const KEY = 'current';

// code: 'unavailable' (no IndexedDB, or it cannot be opened), 'readFailed', 'writeFailed',
// 'conflict' (another tab saved since this tab last read or saved), 'newerVersion' (a newer
// version of the app saved the project; this tab runs an older one).
export class StorageError extends Error {
  constructor(code, cause = null) {
    super(cause?.message ? `${code}: ${cause.message}` : code);
    this.code = code;
    this.reason = cause?.message ?? cause?.name ?? null;
  }
}

// Why a save must not happen, or null. stored: the record in the database (or null); revision:
// the revision this tab last read or saved; force: replace a stored project that did not open.
export function saveRefusal(stored, revision, { force = false, version = VERSION } = {}) {
  if (isNewerVersion(stored, version)) return 'newerVersion';
  const storedRevision = Number.isInteger(stored?.revision) ? stored.revision : 0;
  if (storedRevision !== revision && !force) return 'conflict';
  return null;
}

// True when the record was saved by a newer version than this one. A record without a version
// was saved before versions were recorded (older); an unreadable version counts as newer.
export function isNewerVersion(stored, version = VERSION) {
  if (stored?.appVersion === undefined) return false;
  return !isVersion(stored.appVersion) || compareVersions(stored.appVersion, version) > 0;
}

// Status for the header after a save failed. A refusal (another tab saved, or a newer version
// did) stops saving here with its own explanation; anything else is a failed write that is tried
// again with the next change. Never shown as a failed write when it is a refusal.
const REFUSALS = new Set(['conflict', 'newerVersion']);
export function statusAfterSaveError(error) {
  return REFUSALS.has(error?.code) ? error.code : 'writeFailed';
}

export async function openProjectStore(factory = globalThis.indexedDB) {
  if (!factory) throw new StorageError('unavailable', new Error('IndexedDB is not available'));
  let db;
  try {
    db = await new Promise((resolve, reject) => {
      const request = factory.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('the database is blocked by another tab'));
    });
  } catch (error) {
    throw new StorageError('unavailable', error);
  }
  // Another tab upgrading the database: let it, and stop saving here rather than fail silently.
  db.onversionchange = () => db.close();

  let revision = 0;
  return {
    // The stored record { project, savedAt, revision, appVersion }, or null when nothing is stored yet.
    async load() {
      try {
        const record = await new Promise((resolve, reject) => {
          const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
          request.onsuccess = () => resolve(request.result ?? null);
          request.onerror = () => reject(request.error);
        });
        revision = Number.isInteger(record?.revision) ? record.revision : 0;
        return record;
      } catch (error) {
        throw new StorageError('readFailed', error);
      }
    },

    // Reads and writes in one transaction, so the revision check and the write cannot be split.
    // force skips the check: only when the user chose to replace a stored project that could not
    // be read.
    save(project, { force = false } = {}) {
      return new Promise((resolve, reject) => {
        let transaction;
        let refusal = null;
        let next;
        try {
          transaction = db.transaction(STORE, 'readwrite');
        } catch (error) {
          reject(new StorageError('writeFailed', error));
          return;
        }
        const store = transaction.objectStore(STORE);
        const read = store.get(KEY);
        read.onsuccess = () => {
          refusal = saveRefusal(read.result ?? null, revision, { force });
          if (refusal) {
            transaction.abort();
            return;
          }
          const stored = Number.isInteger(read.result?.revision) ? read.result.revision : 0;
          next = { project, savedAt: new Date().toISOString(), revision: Math.max(stored, revision) + 1, appVersion: VERSION };
          store.put(next, KEY);
        };
        transaction.oncomplete = () => {
          revision = next.revision;
          resolve(next);
        };
        transaction.onabort = () => reject(refusal ? new StorageError(refusal) : new StorageError('writeFailed', transaction.error));
      });
    },
  };
}
