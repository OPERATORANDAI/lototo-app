// Editing operations used by the tag register and the P&ID editor.
// Pure: every operation returns a new project. Nothing is ever left dangling silently: a
// rename updates every reference, and a delete that would orphan references is refused with
// the list of items that still use the id.
import { ID_COLLECTIONS, itemsOf } from './model.js';

export const EDITABLE_COLLECTIONS = Object.freeze([
  'drawings', 'equipment', 'valves', 'blinds', 'junctions', 'terminals',
  'lines', 'drains', 'vents', 'instruments', 'energySources',
]);

// Schema definition that describes the items of each collection.
export const COLLECTION_DEFS = Object.freeze({
  drawings: 'drawing',
  equipment: 'equipment',
  valves: 'valve',
  blinds: 'blind',
  junctions: 'junction',
  terminals: 'terminal',
  lines: 'line',
  drains: 'attachmentPoint',
  vents: 'attachmentPoint',
  instruments: 'instrument',
  energySources: 'energySource',
});

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

export class EditError extends Error {
  constructor(code, params = {}) {
    super(`${code} ${JSON.stringify(params)}`);
    this.code = code;
    this.params = params;
  }
}

export function emptyProject(name) {
  return {
    schemaVersion: 1,
    project: { name },
    drawings: [], equipment: [], valves: [], blinds: [], junctions: [], terminals: [],
    lines: [], drains: [], vents: [], instruments: [], energySources: [], documents: [],
  };
}

export function findItem(project, id) {
  for (const collection of ID_COLLECTIONS) {
    const item = itemsOf(project, collection).find((i) => i.id === id);
    if (item) return { collection, item };
  }
  return null;
}

// Every place where one item refers to another by id, as a readable and writable slot.
function* referenceSlots(project) {
  for (const collection of ID_COLLECTIONS) {
    for (const item of itemsOf(project, collection)) {
      if (item.drawing !== undefined) yield slot(collection, item, 'drawing', item, 'drawing');
    }
  }
  for (const line of itemsOf(project, 'lines')) {
    yield slot('lines', line, 'from', line, 'from');
    yield slot('lines', line, 'to', line, 'to');
  }
  for (const collection of ['drains', 'vents', 'instruments']) {
    for (const item of itemsOf(project, collection)) yield slot(collection, item, 'attachedTo', item, 'attachedTo');
  }
  for (const item of itemsOf(project, 'instruments')) {
    if (item.placedFromDexpi) yield slot('instruments', item, 'placedFromDexpi.from', item.placedFromDexpi, 'from', { soft: true });
  }
  for (const source of itemsOf(project, 'energySources')) {
    for (let i = 0; i < (source.feeds ?? []).length; i++) yield slot('energySources', source, 'feeds', source.feeds, i);
  }
  for (const equipment of itemsOf(project, 'equipment')) {
    for (const kind of ['noDrain', 'noVent']) {
      for (const override of equipment.lototoOverrides?.[kind] ?? []) {
        yield slot('equipment', equipment, `lototoOverrides.${kind}.section`, override, 'section');
      }
    }
  }
  for (const doc of itemsOf(project, 'documents')) yield slot('documents', doc, 'target', doc, 'target');
}

function slot(collection, item, field, holder, key, { soft = false } = {}) {
  return { collection, item, field, soft, get: () => holder[key], set: (value) => { holder[key] = value; } };
}

// Soft references (where an imported item came from) follow a rename but never block a delete.
export function referencesTo(project, id) {
  return [...referenceSlots(project)]
    .filter((s) => !s.soft && s.get() === id && s.item.id !== id)
    .map((s) => ({ collection: s.collection, id: s.item.id, field: s.field }));
}

export function renameId(project, oldId, newId) {
  if (oldId === newId) return project;
  if (!ID_PATTERN.test(newId)) throw new EditError('E_EDIT_ID_INVALID', { id: newId });
  if (findItem(project, newId)) throw new EditError('E_EDIT_ID_TAKEN', { id: newId });
  const next = structuredClone(project);
  const found = findItem(next, oldId);
  if (!found) throw new EditError('E_EDIT_NOT_FOUND', { id: oldId });
  for (const s of referenceSlots(next)) if (s.get() === oldId) s.set(newId);
  found.item.id = newId;
  return next;
}

// Adds an item (originalId null) or replaces it; a changed id is renamed everywhere first.
export function saveItem(project, collection, item, originalId = null) {
  if (!EDITABLE_COLLECTIONS.includes(collection)) throw new EditError('E_EDIT_COLLECTION', { collection });
  if (!ID_PATTERN.test(item.id ?? '')) throw new EditError('E_EDIT_ID_INVALID', { id: item.id ?? '' });

  if (originalId === null) {
    if (findItem(project, item.id)) throw new EditError('E_EDIT_ID_TAKEN', { id: item.id });
    const next = structuredClone(project);
    next[collection] = [...itemsOf(next, collection), structuredClone(item)];
    return next;
  }
  const existing = findItem(project, originalId);
  if (!existing || existing.collection !== collection) throw new EditError('E_EDIT_NOT_FOUND', { id: originalId });
  // Never change the given project, also when the id stays the same (renameId then returns it as is).
  const next = originalId === item.id ? structuredClone(project) : renameId(project, originalId, item.id);
  next[collection] = next[collection].map((i) => (i.id === item.id ? structuredClone(item) : i));
  return next;
}

export function deleteItem(project, collection, id) {
  const existing = findItem(project, id);
  if (!existing || existing.collection !== collection) throw new EditError('E_EDIT_NOT_FOUND', { id });
  const refs = referencesTo(project, id);
  if (refs.length > 0) throw new EditError('E_EDIT_IN_USE', { id, refs });
  const next = structuredClone(project);
  next[collection] = next[collection].filter((i) => i.id !== id);
  return next;
}

// Free id derived from a tag: invalid characters become "-", a suffix makes it unique.
export function suggestId(project, tag) {
  const base =
    String(tag ?? '').trim().replace(/[^A-Za-z0-9_.-]+/g, '-').replace(/-{2,}/g, '-').replace(/^[^A-Za-z0-9]+/, '') || 'item';
  if (!findItem(project, base)) return base;
  for (let n = 2; ; n++) if (!findItem(project, `${base}-${n}`)) return `${base}-${n}`;
}

// Collections whose tag is optional: without a tag an item gets an automatic number, which is
// marked as such wherever it is shown (it is not a tag on the drawing). An untagged valve or blind
// that is an isolation point, or untagged target equipment, is an error on the LOTOTO (CLAUDE.md
// step 7); a DEXPI import often leaves hand valves without a tag.
export const AUTO_NUMBER_PREFIX = Object.freeze({ equipment: 'E', valves: 'V', blinds: 'B', junctions: 'T', terminals: 'X', lines: 'L' });

// First free automatic number with this prefix: T-001, T-002, ...
export function autoNumber(project, prefix) {
  for (let n = 1; ; n++) {
    const id = `${prefix}-${String(n).padStart(3, '0')}`;
    if (!findItem(project, id)) return id;
  }
}

// The id of a new item, which the user never types: derived from the tag (the number of a
// drawing), or an automatic number for an item without tag.
export function newItemId(project, collection, item) {
  const name = collection === 'drawings' ? item.number : item.tag;
  if (String(name ?? '').trim() !== '') return suggestId(project, name);
  const prefix = AUTO_NUMBER_PREFIX[collection];
  if (prefix) return autoNumber(project, prefix);
  return suggestId(project, collection === 'drawings' ? 'PID' : '');
}

// True when the item is shown by its automatic number because it has no tag.
export function isAutoNumbered(collection, item) {
  return Object.hasOwn(AUTO_NUMBER_PREFIX, collection) && String(item?.tag ?? '').trim() === '';
}

// A valve type derived by a DEXPI import stays marked as derived until the user sets another type;
// from then on it is the user's, and the LOTOTO no longer asks to confirm it on site. Saving the
// form without changing the type keeps the mark: confirming is done on site, valve by valve.
export function keepUserType(before, after) {
  if (before?.typeFromDexpi !== true || before.type === after.type) return after;
  const { typeFromDexpi, ...rest } = after;
  return rest;
}

// An instrument placed on a line by a DEXPI import stays marked until the user changes where it is
// attached (item or side) or confirms the location (confirmPlacement). Saving the form without
// changing the location keeps the mark.
export function keepUserPlacement(before, after) {
  if (!before?.placedFromDexpi || (before.attachedTo === after.attachedTo && before.side === after.side)) return after;
  const { placedFromDexpi, ...rest } = after;
  return rest;
}

// The user checked on site where one instrument sits: the mark goes, for this instrument only
// (decision of the user 2026-11-30: no button that confirms all moved instruments at once).
export function confirmPlacement(project, id) {
  const found = findItem(project, id);
  if (!found || found.collection !== 'instruments') throw new EditError('E_EDIT_NOT_FOUND', { id });
  if (!found.item.placedFromDexpi) return project;
  const { placedFromDexpi, ...rest } = found.item;
  return saveItem(project, 'instruments', rest, id);
}

// Starting point for "P&ID toevoegen". A chosen drawing file is attached to the drawing with the
// same number when there is one (attachTo), else to a new drawing whose number is proposed from
// the file name and marked as unchecked (CLAUDE.md "Tekeningbestand").
export function drawingDraft(project, upload = null) {
  const proposed = upload?.suggestedNumber ?? '';
  const key = (s) => String(s ?? '').trim().toUpperCase();
  const existing = proposed ? itemsOf(project, 'drawings').find((d) => key(d.number) === key(proposed)) : undefined;
  return {
    attachTo: existing?.id ?? null,
    draft: drawingDraftFor(project, upload, existing?.id ?? null),
  };
}

// The draft for one choice of target: an existing drawing id, or null for a new drawing.
export function drawingDraftFor(project, upload, attachTo) {
  if (attachTo !== null) {
    const found = findItem(project, attachTo);
    if (found?.collection !== 'drawings') throw new EditError('E_EDIT_NOT_FOUND', { id: attachTo });
    const draft = structuredClone(found.item);
    if (upload?.file) draft.file = upload.file;
    return draft;
  }
  const number = upload?.suggestedNumber ?? '';
  const draft = { id: suggestId(project, number || 'PID'), number, source: 'manual' };
  if (upload?.file) {
    draft.file = upload.file;
    if (number) draft.numberFromFileName = true;
  }
  return draft;
}
