// Browser storage of the current project (CLAUDE.md step 6): IndexedDB, only in this browser on
// this computer; nothing leaves the browser. Every save checks that no other tab or window has
// saved in between (a revision number), so one tab never silently overwrites the work of another.
// Kept for compatibility with projects already stored in browsers; do not rename.
const DB_NAME = 'lototo-sop-app';
const DB_VERSION = 1;
const STORE = 'projects';
const KEY = 'current';

// code: 'unavailable' (no IndexedDB, or it cannot be opened), 'readFailed', 'writeFailed',
// 'conflict' (another tab saved since this tab last read or saved).
export class StorageError extends Error {
  constructor(code, cause = null) {
    super(cause?.message ? `${code}: ${cause.message}` : code);
    this.code = code;
    this.reason = cause?.message ?? cause?.name ?? null;
  }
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
    // The stored record { project, savedAt, revision }, or null when nothing is stored yet.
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
        let conflict = false;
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
          const stored = Number.isInteger(read.result?.revision) ? read.result.revision : 0;
          if (stored !== revision && !force) {
            conflict = true;
            transaction.abort();
            return;
          }
          next = { project, savedAt: new Date().toISOString(), revision: Math.max(stored, revision) + 1 };
          store.put(next, KEY);
        };
        transaction.oncomplete = () => {
          revision = next.revision;
          resolve(next);
        };
        transaction.onabort = () => reject(conflict ? new StorageError('conflict') : new StorageError('writeFailed', transaction.error));
      });
    },
  };
}
