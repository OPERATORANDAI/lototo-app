// Drawing file attached to a P&ID (PDF or image): shown beside manual entry as a reference, never
// read by the isolation logic. Its SHA-256 is always stored and printed with the drawing data on
// every LOTOTO; the embedded copy (base64 in `data`) is optional, so an export can leave it out.
// See CLAUDE.md "Tekeningbestand".
import { sha256HexBytes } from './hash.js';
import { ERROR, INFO, issue, sortIssues } from './issues.js';
import { itemsOf } from './model.js';

export const DRAWING_MEDIA_TYPES = Object.freeze(['application/pdf', 'image/png', 'image/jpeg']);

const SIGNATURES = [
  { mediaType: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { mediaType: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mediaType: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
];

// What an uploaded file is, judged by its content and never by its name: 'drawing' (PDF or image),
// 'xml' (candidate DEXPI export) or 'unknown'.
export function detectFileKind(bytes) {
  for (const { mediaType, bytes: signature } of SIGNATURES) {
    if (startsWith(bytes, signature, 0)) return { kind: 'drawing', mediaType };
  }
  if (looksLikeXml(bytes)) return { kind: 'xml', mediaType: 'application/xml' };
  return { kind: 'unknown', mediaType: null };
}

// Proposed drawing number: the file name without folder and extension. The user must check it;
// the drawing records that it came from the file name (numberFromFileName).
export function suggestDrawingNumber(fileName) {
  const base = String(fileName ?? '').split(/[\\/]/).pop();
  const withoutExtension = base.includes('.') ? base.slice(0, base.lastIndexOf('.')) : base;
  const number = withoutExtension.replace(/\s+/g, ' ').trim();
  return number === '' ? null : number;
}

// Everything the app needs from a chosen file; `file` is the drawing.file record for a drawing.
export async function describeUpload(fileName, bytes) {
  const detected = detectFileKind(bytes);
  if (detected.kind !== 'drawing') return { ...detected, file: null, suggestedNumber: null };
  return {
    ...detected,
    file: {
      name: fileName,
      mediaType: detected.mediaType,
      size: bytes.length,
      sha256: await sha256HexBytes(bytes),
      data: bytesToBase64(bytes),
    },
    suggestedNumber: suggestDrawingNumber(fileName),
  };
}

// Checks every embedded drawing file and imported DEXPI file against its recorded hash, size and
// type. A mismatch means the file is not the one the hash on the LOTOTO stands for: error. A file
// recorded without embedded copy is fine, but stated (info).
export async function verifyDrawingFiles(project) {
  const issues = [];
  for (const drawing of itemsOf(project, 'drawings')) {
    await verifyFile(drawing.id, drawing.file, FILE_ISSUES.drawing, issues);
    await verifyFile(drawing.id, drawing.dexpi?.file, FILE_ISSUES.dexpi, issues);
  }
  return sortIssues(issues);
}

const FILE_ISSUES = {
  drawing: { notIncluded: 'I_DRAWING_FILE_NOT_INCLUDED', invalid: 'E_DRAWING_FILE_DATA_INVALID', mismatch: 'E_DRAWING_FILE_MISMATCH' },
  dexpi: { notIncluded: 'I_DEXPI_FILE_NOT_INCLUDED', invalid: 'E_DEXPI_FILE_DATA_INVALID', mismatch: 'E_DEXPI_FILE_MISMATCH' },
};

async function verifyFile(drawingId, file, codes, issues) {
  if (file === null || typeof file !== 'object') return;
  if (file.data === undefined) {
    issues.push(issue(INFO, codes.notIncluded, [drawingId], { name: file.name ?? null }));
    return;
  }
  const bytes = base64ToBytes(file.data);
  if (!bytes) {
    issues.push(issue(ERROR, codes.invalid, [drawingId], { name: file.name ?? null }));
    return;
  }
  const actual = {
    sha256: await sha256HexBytes(bytes),
    size: bytes.length,
    mediaType: detectFileKind(bytes).mediaType,
  };
  for (const field of ['sha256', 'size', 'mediaType']) {
    if (actual[field] !== file[field]) {
      issues.push(issue(ERROR, codes.mismatch, [drawingId], {
        name: file.name ?? null, field, recorded: file[field] ?? null, actual: actual[field],
      }));
    }
  }
}

export function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

// Strict: only canonical base64 without whitespace is accepted; anything else returns null.
export function base64ToBytes(text) {
  if (typeof text !== 'string' || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null;
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function startsWith(bytes, signature, offset) {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((b, i) => bytes[offset + i] === b);
}

// "<" after an optional byte order mark and white space (UTF-8, or UTF-16 with BOM).
function looksLikeXml(bytes) {
  if (startsWith(bytes, [0xff, 0xfe, 0x3c, 0x00], 0) || startsWith(bytes, [0xfe, 0xff, 0x00, 0x3c], 0)) return true;
  let i = startsWith(bytes, [0xef, 0xbb, 0xbf], 0) ? 3 : 0;
  while (i < bytes.length && [0x20, 0x09, 0x0a, 0x0d].includes(bytes[i])) i++;
  return bytes[i] === 0x3c;
}
