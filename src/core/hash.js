// Input hash that ties an approval to the exact project data it was based on.
// SHA-256 over canonical JSON (object keys sorted, no whitespace). Generated documents are
// excluded, so recording an approval does not change the hash. Array order is kept: any
// change, including reordering, voids an approval (conservative, see CLAUDE.md).
// Of an attached drawing file and an imported DEXPI file only the SHA-256 counts: renaming it or
// leaving the embedded copy out of an export does not void an approval, another file does
// (CLAUDE.md).
import { compareStrings } from './order.js';

export function canonicalJson(value) {
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') {
    throw new Error(`Cannot serialise ${typeof value} to canonical JSON`);
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error(`Cannot serialise non-finite number ${value} to canonical JSON`);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort(compareStrings);
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export async function sha256Hex(text) {
  return sha256HexBytes(new TextEncoder().encode(text));
}

export async function sha256HexBytes(bytes) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function inputHash(project) {
  return `sha256:${await sha256Hex(canonicalJson(hashedInput(project)))}`;
}

function hashedInput(project) {
  const { documents, ...input } = project;
  if (!Array.isArray(input.drawings)) return input;
  const onlyHash = (file) => (file !== null && typeof file === 'object' ? { sha256: file.sha256 } : file);
  const fileOnlyHash = (d) => {
    if (d === null || typeof d !== 'object') return d;
    const result = { ...d };
    if ('file' in d) result.file = onlyHash(d.file);
    if (d.dexpi !== null && typeof d.dexpi === 'object' && 'file' in d.dexpi) result.dexpi = { ...d.dexpi, file: onlyHash(d.dexpi.file) };
    return result;
  };
  return { ...input, drawings: input.drawings.map(fileOnlyHash) };
}
