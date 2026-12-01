// Practical test part A (CLAUDE.md "Praktijktest A"): the official DEXPI reference P&ID (1.3 C01,
// CC BY 4.0, see README.md here) completed into a P&ID from which every LOTOTO can be made.
//
// Never edited by hand in a JSON file: the imported DEXPI project is completed by a list of
// changes, each applied through the same tested functions as the app (src/core/edit.js,
// src/core/branch.js "Omzetten naar aftap/vent"), so this also tests import -> edit -> LOTOTO.
//
// EVERYTHING ADDED HERE IS FICTITIOUS: it is not on the DEXPI drawing and not in any real plant.
// Every added or changed item says so in its description ("TEST – fictief aangevuld"), where the
// schema has a description; otherwise (drawing, terminal, line) see the notes per change.
// Valve types derived from DEXPI are never "confirmed": that is a check on site, so the warning
// "kleptype uit DEXPI – bevestig ter plaatse" stays on every LOTOTO.
import { prepareDexpiImport } from '../../../src/core/dexpi-import.js';
import { convertBranch } from '../../../src/core/branch.js';
import { describeUpload } from '../../../src/core/drawing-file.js';
import { EditError, drawingDraftFor, emptyProject, findItem, newItemId, saveItem } from '../../../src/core/edit.js';

export const MARK = 'TEST – fictief aangevuld';
export const PROJECT_NAME = 'DEXPI C01 – praktijktest A (TEST – fictief aangevuld)';
const note = (text) => `${MARK}: ${text}`;

// The changes, in order. Each has a short reason (why) and is applied by apply() below.
export const CHANGES = [
  // ---------- Drawing data ----------
  {
    why: 'Revisiedatum en as-built komen nooit uit DEXPI; zonder deze gegevens weigert de app elke LOTOTO. '
      + 'De revisie (R2.2) staat in het DEXPI-bestand en blijft zoals die is.',
    do: (p) => edit(p, '123-A93', (d) => ({ ...d, revisionDate: '2026-12-01', asBuiltVerifiedBy: MARK, asBuiltVerifiedOn: '2026-12-01' })),
  },

  // ---------- Sides of equipment with more than one chamber ----------
  {
    why: 'Tank T4750 heeft in DEXPI twee chambers zonder koppeling aan de nozzles. Alle aansluitingen en de '
      + 'temperatuurmeting op Chamber-1 (de procesruimte); Chamber-2 krijgt een eigen aftap en vent (zie onder). '
      + 'Voorzichtig: voor de isolatie blijven beide zijden verbonden, dus de grens van de tank omvat beide.',
    do: (p) => {
      for (const [line, field] of [['47123-2', 'toSide'], ['47124', 'fromSide'], ['47125-2', 'toSide'], ['47127-2', 'toSide']]) {
        p = edit(p, line, (l) => ({ ...l, [field]: 'Chamber-1' }));
      }
      return edit(p, 'TICSA4750.03', (i) => ({ ...i, side: 'Chamber-1' }));
    },
  },

  // ---------- Open ends: what they are ----------
  {
    why: 'De vier onbekende aansluitingen zijn de koelwateraan- en -afvoer van H1007 en H1008 (Chamber-2, '
      + 'regelklep TV4750.03 faalt open: koeling). Gekozen: off-page (koelwaternet op een andere tekening).',
    do: (p) => {
      for (const [id, text] of [['X-003', 'koelwateraanvoer H1007'], ['X-004', 'koelwaterretour H1007'],
        ['X-005', 'koelwateraanvoer H1008'], ['X-006', 'koelwaterretour H1008']]) {
        p = edit(p, id, (t) => ({ ...t, kind: 'off-page', connectsTo: note(text) }));
      }
      return p;
    },
  },

  // ---------- Isolation valves ----------
  // C01 has no valve between the off-page connectors and the equipment, and none around the
  // control valves: without them every LOTOTO isolates the whole unit or ends at an off-page
  // connector without isolation (error). Each new valve is a hand valve at the place where a real
  // plant has one; tags are fictitious.
  {
    why: 'Toevoer X-001 gaat zonder afsluiter naar P4711 (open eind off-page = error). Zuigafsluiter P4711.',
    do: (p) => insertValve(p, '47121', { tag: 'HV4711.01', body: 'ball', description: note('zuigafsluiter P4711') }),
  },
  {
    why: 'Persafsluiter P4711: scheidt de pomp van H1007; zonder deze valt de wisselaar in de grens van de pomp.',
    do: (p) => insertValve(p, '47122', { tag: 'HV4711.02', body: 'ball', description: note('persafsluiter P4711') }),
  },
  {
    why: 'Regelklep HV4750.01 isoleert niet (beslissing 7). Blokafsluiters vóór en na de regelklep, zodat H1007 en '
      + 'T4750 elk apart te isoleren zijn; de regelklep zelf valt dan in geen enkele grens.',
    do: (p) => {
      p = insertValve(p, '47123', { tag: 'HV4750.11', body: 'gate', description: note('blokafsluiter vóór regelklep HV4750.01') });
      return insertValve(p, '47123-2', { tag: 'HV4750.12', body: 'gate', description: note('blokafsluiter na regelklep HV4750.01, inlaat T4750') });
    },
  },
  {
    why: 'Idem voor regelklep PV4712.02 tussen H1008 en T4750.',
    do: (p) => {
      p = insertValve(p, '47127', { tag: 'HV4712.12', body: 'gate', description: note('blokafsluiter vóór regelklep PV4712.02') });
      return insertValve(p, '47127-2', { tag: 'HV4712.13', body: 'gate', description: note('blokafsluiter na regelklep PV4712.02, inlaat T4750') });
    },
  },
  {
    why: 'Veiligheidsklep SV 104.01 blaast af naar T4750 en isoleert niet: zonder afsluiters valt de tank in de grens '
      + 'van P4712 en P4712 in die van de tank. Blokafsluiter vóór en na de veiligheidsklep (normaal vergrendeld open, '
      + 'CSO); met één afsluiter zou de leiding tussen veiligheidsklep en afsluiter een eigen sectie met eigen aftap en vent worden.',
    do: (p) => {
      p = insertValve(p, '47125', { tag: 'HV4712.03', body: 'gate', description: note('blokafsluiter vóór SV 104.01, normaal vergrendeld open (CSO)') });
      return insertValve(p, '47125-2', { tag: 'HV4712.04', body: 'gate', description: note('blokafsluiter na SV 104.01, normaal vergrendeld open (CSO)') });
    },
  },
  {
    why: 'Afvoer X-002 (off-page) zonder afsluiter: afsluiter in de afvoerleiding.',
    do: (p) => insertValve(p, '47126-13', { tag: 'HV4712.21', body: 'ball', description: note('afsluiter afvoer naar X-002') }),
  },
  {
    why: 'Koelwater (off-page) zonder afsluiters: aanvoer- en retourafsluiter bij H1007 en H1008. Bij H1008 komt de '
      + 'retourafsluiter na regelklep TV4750.03 (de regelklep blijft binnen de grens van H1008).',
    do: (p) => {
      p = insertValve(p, '47130', { tag: 'HV1007.01', body: 'butterfly', description: note('koelwateraanvoer H1007') });
      p = insertValve(p, '47131', { tag: 'HV1007.02', body: 'butterfly', description: note('koelwaterretour H1007') });
      p = insertValve(p, '47140', { tag: 'HV1008.01', body: 'butterfly', description: note('koelwateraanvoer H1008') });
      return insertValve(p, '47141-2', { tag: 'HV1008.02', body: 'butterfly', description: note('koelwaterretour H1008, na TV4750.03') });
    },
  },

  // ---------- Tags for isolation valves without a tag ----------
  {
    why: 'Isolatiekleppen zonder tag geven een error (geen slot en label op iets wat niet te identificeren is). '
      + 'Alleen de kleppen die isolatiepunt zijn; terugslagklep V-002 ligt in geen grens en blijft zonder tag.',
    do: (p) => {
      for (const [id, tag, text] of [
        ['V-001', 'HV4750.21', 'uitlaatafsluiter T4750'],
        ['V-003', 'HV4712.01', 'zuigafsluiter P4712'],
        ['V-005', 'HV4712.31', 'afsluiter naar manometer PI4712.01'],
        ['V-006', 'HV4712.02', 'persafsluiter P4712, toevoer H1008'],
        ['V-007', 'HV4712.32', 'afsluiter naar druktransmitter PICSA4712.02'],
      ]) p = edit(p, id, (v) => ({ ...v, tag, description: note(`tag ${text}`) }));
      return p;
    },
  },

  // ---------- Drains and vents ----------
  {
    why: 'Klep V-004 op T-stuk T-001 (perszijde P4712) heeft niets erachter: met "Omzetten naar aftap/vent" een aftap '
      + '(laagste punt van de persleiding). Afvoer: open riool, medium onbekend (geen HMB).',
    do: (p) => convertBranch(p, 'V-004', { kind: 'drains', tag: 'DR4712.01', destination: 'open-drain', description: note('aftap perszijde P4712 (was klep V-004)') }).project,
  },
  {
    why: 'Elke sectie heeft een eigen aftap (laagste punt) en vent (hoogste punt) nodig (beslissingen 3 en 7). '
      + 'C01 tekent ze niet; hier op de plaats waar een echte installatie ze heeft.',
    do: (p) => {
      const points = [
        ['drains', 'DR4711.01', 'P4711', undefined, 'open-drain', 'aftap pomphuis P4711'],
        ['vents', 'VT4711.01', 'P4711', undefined, 'atmosphere', 'vent pomphuis P4711'],
        ['drains', 'DR1007.01', 'H1007', 'Chamber-1', 'open-drain', 'aftap proceszijde H1007'],
        ['vents', 'VT1007.01', 'H1007', 'Chamber-1', 'atmosphere', 'vent proceszijde H1007'],
        ['drains', 'DR1007.02', 'H1007', 'Chamber-2', 'open-drain', 'aftap koelwaterzijde H1007'],
        ['vents', 'VT1007.02', 'H1007', 'Chamber-2', 'atmosphere', 'vent koelwaterzijde H1007'],
        ['drains', 'DR4750.01', 'T4750', 'Chamber-1', 'open-drain', 'bodemaftap T4750 Chamber 1'],
        ['vents', 'VT4750.01', 'T4750', 'Chamber-1', 'atmosphere', 'vent dak T4750 Chamber 1'],
        ['drains', 'DR4750.02', 'T4750', 'Chamber-2', 'open-drain', 'bodemaftap T4750 Chamber 2'],
        ['vents', 'VT4750.02', 'T4750', 'Chamber-2', 'atmosphere', 'vent dak T4750 Chamber 2'],
        ['vents', 'VT4712.01', 'T-002', undefined, 'atmosphere', 'vent hoogste punt persleiding P4712'],
        ['drains', 'DR1008.01', 'H1008', 'Chamber-1', 'open-drain', 'aftap proceszijde H1008'],
        ['vents', 'VT1008.01', 'H1008', 'Chamber-1', 'atmosphere', 'vent proceszijde H1008'],
        ['drains', 'DR1008.02', 'H1008', 'Chamber-2', 'open-drain', 'aftap koelwaterzijde H1008'],
        ['vents', 'VT1008.02', 'H1008', 'Chamber-2', 'atmosphere', 'vent koelwaterzijde H1008'],
      ];
      for (const [kind, tag, attachedTo, side, destination, text] of points) {
        p = add(p, kind, { tag, attachedTo, ...(side ? { side } : {}), destination, description: note(text), drawing: '123-A93' }).project;
      }
      return p;
    },
  },

  // ---------- Energy sources ----------
  {
    why: 'Pompen zonder energiebron geven een error (beslissing 4): motor van elke pomp via een MCC-breaker. '
      + 'C01 heeft geen roerwerk.',
    do: (p) => {
      p = add(p, 'energySources', { tag: 'M4711', kind: 'electrical', feeds: ['P4711'], rating: '400 V',
        isolationDevice: { type: 'breaker', tag: 'MCC-1-4711', location: note('MCC-1') } }).project;
      return add(p, 'energySources', { tag: 'M4712', kind: 'electrical', feeds: ['P4712'], rating: '400 V',
        isolationDevice: { type: 'breaker', tag: 'MCC-1-4712', location: note('MCC-1') } }).project;
    },
  },
  {
    why: 'Actuatorlucht van de bediende kleppen, elk met een eigen luchtafsluiter. Voor TV4750.03 (faalt open, binnen '
      + 'de grens van H1008) nodig om de klep als doorgaand mee te tellen; zonder geregistreerde lucht splitst hij.',
    do: (p) => {
      for (const valve of ['HV4750.01', 'PV4712.02', 'TV4750.03']) {
        p = add(p, 'energySources', { tag: `IA-${valve}`, kind: 'pneumatic', feeds: [valve], rating: '6 barg',
          isolationDevice: { type: 'valve', tag: `IA-${valve}-HV`, location: note(`instrumentluchtafsluiter bij ${valve}`) } }).project;
      }
      return p;
    },
  },
];

// ---------- Helpers, all through src/core/edit.js ----------

// Replace one item by the result of change(item); the id stays.
function edit(project, id, change) {
  const found = findItem(project, id);
  if (!found) throw new EditError('E_EDIT_NOT_FOUND', { id });
  return saveItem(project, found.collection, change(structuredClone(found.item)), id);
}

// Add an item; its id is derived from the tag as in the app (the user never types an id).
export function add(project, collection, item) {
  const withId = { ...item, id: newItemId(project, collection, item) };
  return { project: saveItem(project, collection, withId), id: withId.id };
}

// A new hand valve in a line: line A-B becomes A-valve (the existing line) and valve-B (a new part
// of the same line number). The side at B moves with the new part.
export function insertValve(project, lineId, valve) {
  const line = findItem(project, lineId).item;
  let { project: p, id: valveId } = add(project, 'valves', { type: 'manual', drawing: line.drawing, ...valve });
  const { toSide, ...rest } = line;
  p = saveItem(p, 'lines', { ...rest, to: valveId }, lineId);
  const part = { tag: line.tag, from: valveId, to: line.to, ...(toSide ? { toSide } : {}), drawing: line.drawing };
  if (line.nominalSize) part.nominalSize = line.nominalSize;
  return add(p, 'lines', part).project;
}

export { convertBranch };

export function applyChanges(project, changes = CHANGES) {
  return changes.reduce((p, change) => change.do(p), project);
}

// The imported C01 project, completed. With drawingImage (the PNG of the original C01 drawing, see
// README.md), that image is attached to drawing 123/A93 as "P&ID toevoegen" does for a file with the
// drawing chosen by the user (src/core/drawing-file.js, src/core/edit.js), so "Tekening" at
// Controleren shows it. The image is the original drawing: nothing added here is on it.
export async function completedC01(bytes, { drawingImage = null } = {}) {
  const { project } = await prepareDexpiImport(emptyProject(PROJECT_NAME), 'C01V04-VER.EX01.xml', bytes);
  const completed = applyChanges(project);
  if (!drawingImage) return completed;
  const upload = await describeUpload(DRAWING_IMAGE_NAME, drawingImage);
  if (upload.kind !== 'drawing') throw new Error(`${DRAWING_IMAGE_NAME}: not a drawing file (${upload.kind})`);
  // The file name does not give the drawing number, so the user chooses drawing 123/A93 in the dialog.
  return saveItem(completed, 'drawings', drawingDraftFor(completed, upload, '123-A93'), '123-A93');
}

export const DRAWING_IMAGE_NAME = 'C01V04-VER.EX01.png';
