// Project file collections and the role each plays in the P&ID graph.

// Collections whose items are graph nodes, mapped to the node kind.
export const NODE_COLLECTIONS = Object.freeze({
  equipment: 'equipment',
  valves: 'valve',
  blinds: 'blind',
  junctions: 'junction',
  terminals: 'terminal',
});

// Collections whose items hang on a node or line; they are never graph nodes.
export const ATTACHMENT_COLLECTIONS = Object.freeze({
  drains: 'drain',
  vents: 'vent',
  instruments: 'instrument',
});

// Drain/vent destinations that are closed systems: back-flow possible, and a drain to one is
// closed again after draining (CLAUDE.md decision 10).
export const HEADER_DESTINATIONS = Object.freeze(new Set(['closed-drain', 'flare']));

// An instrument that shows the pressure in its section: ISA-5.1 first letter P with a readout
// function (I indicate, T transmit, G gauge, R record, C control). Differential pressure (PD..),
// pressure switches (PS..) and bare elements (PE) do not show that a section is at zero.
export function isPressureGauge(instrument) {
  return /^P[ITGRC]/i.test(String(instrument.type).trim());
}

// Every collection whose items carry an id; ids are unique across all of them.
export const ID_COLLECTIONS = Object.freeze([
  'drawings',
  ...Object.keys(NODE_COLLECTIONS),
  'lines',
  ...Object.keys(ATTACHMENT_COLLECTIONS),
  'energySources',
  'documents',
]);

// Optional collections may be absent from a project file.
export function itemsOf(project, collection) {
  return Array.isArray(project[collection]) ? project[collection] : [];
}

// Drawing data shown on every LOTOTO. Of an attached file: name, type and hash, never its content.
const DRAWING_FIELDS = ['id', 'number', 'title', 'revision', 'revisionDate', 'asBuiltVerifiedBy', 'asBuiltVerifiedOn'];

export function drawingSummary(drawing) {
  const summary = Object.fromEntries(DRAWING_FIELDS.filter((f) => drawing[f] !== undefined).map((f) => [f, drawing[f]]));
  const file = drawing.file;
  if (file !== null && typeof file === 'object') {
    summary.file = { name: file.name, mediaType: file.mediaType, sha256: file.sha256, included: typeof file.data === 'string' };
  }
  // The DEXPI file the P&ID was imported from: its SHA-256 is on every LOTOTO, like the drawing's.
  const dexpi = drawing.dexpi?.file;
  if (dexpi !== null && typeof dexpi === 'object') {
    summary.dexpi = { name: dexpi.name, sha256: dexpi.sha256, included: typeof dexpi.data === 'string' };
  }
  return summary;
}

// The P&ID layer is present when there is at least one drawing and one graph node.
export function hasPidData(project) {
  const hasNodes = Object.keys(NODE_COLLECTIONS).some((c) => itemsOf(project, c).length > 0);
  return itemsOf(project, 'drawings').length > 0 && hasNodes;
}
