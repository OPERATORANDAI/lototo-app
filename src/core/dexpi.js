// DEXPI file -> DEXPI plant (CLAUDE.md step 7). Recognises the format by the root element:
// <PlantModel> is DEXPI 1.x (Proteus XML), <Model> is DEXPI 2.x (step 7c). Both give the same
// plant, so the import into the project does not depend on the format. A file that
// cannot be read is refused with the reason, never half read. What is read but not recognised is
// listed in plant.notes.
import { modelVersion, readModel } from './dexpi-model.js';
import { readProteus } from './dexpi-proteus.js';
import { XmlError, decodeXml, parseXml } from './xml.js';

export class DexpiError extends Error {
  constructor(code, params = {}) {
    super(`${code} ${JSON.stringify(params)}`);
    this.code = code;
    this.params = params;
  }
}

// Bytes (Uint8Array) -> plant. Throws DexpiError:
//   notXml       not well-formed XML (params.reason: XmlError code, params.at: line and column)
//   notDexpi     XML, but not a DEXPI P&ID (params.root: the root element)
//   dexpiVersion a DEXPI <Model> of another major version than 2 (params.version): never half read
export function readDexpi(bytes) {
  let root;
  try {
    root = parseXml(decodeXml(bytes));
  } catch (error) {
    if (error instanceof XmlError) throw new DexpiError('notXml', { reason: error.code, ...error.params });
    throw error;
  }
  if (root.name === 'PlantModel') return readProteus(root);
  if (root.name === 'Model' && root.children.some((c) => c.name === 'Import' && /dexpi/i.test(c.attributes.source ?? ''))) {
    const version = modelVersion(root);
    if (!/^2(\.|$)/.test(version ?? '')) throw new DexpiError('dexpiVersion', { version: version ?? '?' });
    return readModel(root);
  }
  throw new DexpiError('notDexpi', { root: root.name });
}

// What was recognised and what not, for the import report and the development script:
//   recognised   { '<kind>': { '<DEXPI class>': count } }  (equipment by project type)
//   notes        { '<code>': count }
export function summarizeDexpi(plant) {
  const recognised = {};
  const add = (kind, dexpiClass) => {
    recognised[kind] ??= {};
    recognised[kind][dexpiClass] = (recognised[kind][dexpiClass] ?? 0) + 1;
  };
  for (const e of plant.equipment) add(e.kind === 'drive' ? 'drive' : `equipment:${e.type ?? 'other'}`, e.dexpiClass);
  for (const item of plant.items) {
    const kind = item.kind === 'valve' ? `valve:${item.actuator ? 'actuated' : 'manual'}` : item.kind;
    add(kind, item.dexpiClass);
  }
  for (const instrument of plant.instruments) add('instrument', instrument.type);
  const notes = {};
  for (const note of plant.notes) notes[note.code] = (notes[note.code] ?? 0) + 1;
  return {
    links: plant.links.length,
    openEnds: plant.links.filter((l) => l.from === null || l.to === null).length,
    recognised: sortKeys(recognised),
    notes: sortKeys(notes),
  };
}

function sortKeys(object) {
  return Object.fromEntries(Object.keys(object).sort().map((k) => [k, typeof object[k] === 'object' ? sortKeys(object[k]) : object[k]]));
}
