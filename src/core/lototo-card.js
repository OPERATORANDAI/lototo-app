// Layout of the LOTOTO card (step 3, CLAUDE.md "Interface"), language-neutral like the LOTOTO
// document it is made from: which issues get a tick box, which energy kinds are shown, the rows
// of the isolation table with the position each point must be in, the row that carries the lock
// number of each point, and the try-out checks grouped by kind of energy. Text comes from the
// renderer and i18n; the order of the steps is the document's and is never changed here.
import { HEADER_DESTINATIONS } from './model.js';

// Kinds of energy in the order they are shown; pressure and temperature always follow.
export const ENERGY_ORDER = Object.freeze(['electrical', 'pneumatic', 'hydraulic', 'steam', 'mechanical', 'other']);

// Position ("stand") per step kind; a blind depends on its type.
const POSITIONS = {
  stop: 'off',
  isolateEnergy: 'off',
  closeValve: 'closed',
  closeActuatedValve: 'closed',
  failOpenIsolate: 'off',
  failOpenVerify: 'open',
  lockAndTag: 'locked',
  vent: 'open',
  ventOpenEnd: 'open',
  drain: 'open',
  closeHeaderDrain: 'closedLocked',
  keepOpen: 'open',
};
const BLIND_POSITIONS = { spectacle: 'closed', spade: 'fitted', 'blind-flange': 'fitted' };

export function lototoCard(doc) {
  const of = (severity) => doc.issueGroups.filter((g) => g.main.severity === severity);
  const card = {
    status: doc.refused ? 'refused' : doc.usable ? 'usable' : 'unusable',
    errors: of('error'),
    warnings: of('warning'),
    infos: of('info'),
    dexpiValves: doc.dexpiValves ?? [],
    energies: [],
    rows: [],
  };
  if (doc.refused) return card;
  card.energies = energies(doc);
  if (doc.usable) card.rows = rows(doc);
  return card;
}

// Number of warnings the approver ticks off, including follow-up issues under a main issue and
// each valve whose type from DEXPI is to be confirmed on site.
export function warningCount(card) {
  return [...card.errors, ...card.warnings, ...card.infos]
    .flatMap((g) => [g.main, ...g.related])
    .filter((i) => i.severity === 'warning').length + card.dexpiValves.length;
}

function energies(doc) {
  const kinds = ENERGY_ORDER.filter((kind) => doc.energySources.some((s) => s.kind === kind));
  const unknown = doc.energySources.filter((s) => !ENERGY_ORDER.includes(s.kind));
  if (unknown.length > 0) throw new Error(`Unknown energy kind: ${unknown[0].kind}`);
  return [
    ...kinds.map((kind) => ({ kind, sources: doc.energySources.filter((s) => s.kind === kind).map((s) => s.id) })),
    { kind: 'pressure', sections: doc.sections.length },
    { kind: 'temperature', equipment: doc.envelopeEquipment },
  ];
}

function rows(doc) {
  const source = (id) => doc.energySources.find((s) => s.id === id);
  const point = (id) => doc.isolationPoints.find((p) => p.id === id);
  // Every point and isolation device gets its lock number on the row where it is closed or
  // switched off (CLAUDE.md "Interface"); the lock-and-tag step refers to those rows.
  const lockRow = new Map();
  const claim = (number, ids) => {
    const fresh = ids.filter((id) => !lockRow.has(id));
    for (const id of fresh) lockRow.set(id, number);
    return fresh;
  };

  return doc.steps.map((step, i) => {
    const number = i + 1;
    const row = { number, step, kind: step.kind, energy: null, tags: [], position: POSITIONS[step.kind] ?? null, locks: [] };
    switch (step.kind) {
      case 'notify':
      case 'ventOverride':
      case 'drainOverride':
        return row;
      case 'stop':
        return { ...row, tags: [step.equipment] };
      case 'isolateEnergy':
        return { ...row, energy: source(step.source).kind, tags: [step.source], locks: claim(number, [step.source]) };
      case 'closeValve':
        return { ...row, energy: 'pressure', tags: [step.point], locks: claim(number, [step.point]) };
      case 'closeActuatedValve':
        return { ...row, energy: 'pressure', tags: [step.point], locks: claim(number, [step.point, ...point(step.point).actuatorSources]) };
      case 'blind':
        return { ...row, energy: 'pressure', tags: [step.point], position: BLIND_POSITIONS[point(step.point).type], locks: claim(number, [step.point]) };
      case 'failOpenIsolate': {
        const valve = doc.failOpenValves.find((v) => v.id === step.valve);
        return { ...row, energy: source(valve.energySources[0])?.kind ?? null, tags: [step.valve], locks: claim(number, valve.energySources) };
      }
      case 'failOpenVerify':
        return { ...row, energy: 'pressure', tags: [step.valve] };
      case 'lockAndTag': {
        const items = [...step.points, ...step.sources];
        const missing = items.filter((id) => !lockRow.has(id));
        if (missing.length > 0) throw new Error(`No row for the lock of ${missing.join(', ')}`);
        const lockRows = [...new Set(items.map((id) => lockRow.get(id)))].sort((a, b) => a - b);
        return { ...row, energy: 'lock', tags: items, lockRows };
      }
      case 'vent':
        return { ...row, energy: 'pressure', tags: [step.vent], section: step.section };
      case 'ventOpenEnd':
        return { ...row, energy: 'pressure', tags: [step.terminal], section: step.section };
      case 'drain':
        return { ...row, energy: 'pressure', tags: [step.drain], section: step.section };
      case 'tryOut':
        return { ...row, groups: tryOutGroups(step.checks, number) };
      case 'closeHeaderDrain':
        return { ...row, energy: 'pressure', tags: [step.drain], section: step.section, locks: claim(number, [step.drain]) };
      case 'keepOpen':
        return { ...row, energy: 'pressure', tags: keptOpen(doc, step.exceptHeaderDrains) };
      default:
        throw new Error(`Unknown LOTOTO step kind: ${step.kind}`);
    }
  });
}

// Consecutive checks of the same kind of energy form one group. The order is never changed:
// stored energy is released before the start test, so the checks keep the document's numbering.
function tryOutGroups(checks, stepNumber) {
  const groups = [];
  checks.forEach((check, j) => {
    const entry = { number: `${stepNumber}.${j + 1}`, check };
    if (groups.at(-1)?.energy === check.energy) groups.at(-1).checks.push(entry);
    else groups.push({ energy: check.energy, checks: [entry] });
  });
  return groups;
}

// Vents, open ends and drains that stay open during the work; a drain to a closed header is
// closed and locked in its own step (CLAUDE.md decision 10).
function keptOpen(doc, exceptHeaderDrains) {
  return doc.sections.flatMap((s) => [
    ...s.vents.map((v) => v.id),
    ...s.openEnds,
    ...s.drains.filter((d) => !(exceptHeaderDrains && HEADER_DESTINATIONS.has(d.destination))).map((d) => d.id),
  ]);
}
