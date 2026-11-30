// Builds a language-neutral draft LOTOTO document from the isolation result.
// The document holds ids, enum values and issue codes only; text comes from the renderer and
// i18n. Steps follow the order fixed in CLAUDE.md "Eisen voor de LOTOTO-weergave".
// Status is always CONCEPT; approval is tracked separately against the input hash and the output
// hash (the LOTOTO itself), never against the app version (CLAUDE.md step 8).
import { layersNotIncluded, LAYERS_USED } from './completeness.js';
import { verifyDrawingFiles } from './drawing-file.js';
import { AUTO_NUMBER_PREFIX, isAutoNumbered } from './edit.js';
import { inputHash as computeInputHash, outputHash as computeOutputHash } from './hash.js';
import { generateIsolation } from './isolation.js';
import { hasErrors, sortIssues } from './issues.js';
import { HEADER_DESTINATIONS, ID_COLLECTIONS, drawingSummary, isPressureGauge, itemsOf } from './model.js';
import { compareStrings } from './order.js';
import { VERSION } from '../version.js';

export const LOTOTO_FORMAT = 'lototo/1';

const PATH_ISSUES = new Set(['E_PSV_OUTLET_NOT_ISOLATED', 'E_UNISOLATED_PATH']);
// Shown in a box of their own, one tick box per valve (CLAUDE.md step 7).
const DEXPI_VALVE_ISSUE = 'W_VALVE_TYPE_FROM_DEXPI';
const SECTION_FOLLOW_UP_ISSUES = new Set(['E_NO_DRAIN', 'E_NO_VENT']);
const OVERRIDE_ISSUES = { W_NO_DRAIN_OVERRIDDEN: 'noDrain', W_NO_VENT_OVERRIDDEN: 'noVent' };
const MOTOR_DRIVEN_EQUIPMENT = new Set(['pump', 'compressor', 'fan', 'agitator']);
// Drives that can keep stored energy after isolation (accumulator, air receiver).
const STORED_ENERGY_KINDS = ['pneumatic', 'hydraulic'];

// The document carries the app version that made it (for an audit) and its output hash.
export async function generateLototo(project, targetId, schema, { generatedAt, appVersion = VERSION }) {
  const isolation = withFileIssues(generateIsolation(project, targetId, schema), await verifyDrawingFiles(project));
  const doc = buildLototo(project, isolation, { generatedAt, inputHash: await computeInputHash(project) });
  return { ...doc, appVersion, outputHash: await computeOutputHash(doc) };
}

// A drawing file that does not match its recorded hash blocks every LOTOTO, like any other
// error in the project; other file issues are added to the LOTOTO's issues.
function withFileIssues(isolation, fileIssues) {
  if (fileIssues.length === 0) return isolation;
  const issues = sortIssues([...isolation.issues, ...fileIssues]);
  if (isolation.refused || !hasErrors(fileIssues)) return { ...isolation, ok: isolation.ok && !hasErrors(fileIssues), issues };
  return { ok: false, refused: true, status: isolation.status, target: isolation.target, issues };
}

export function buildLototo(project, isolation, { generatedAt, inputHash }) {
  const index = indexItems(project);
  const targetItem = index.get(isolation.target);
  const doc = {
    format: LOTOTO_FORMAT,
    status: 'CONCEPT',
    refused: isolation.refused,
    usable: isolation.ok && !isolation.refused,
    target: targetItem?.collection === 'equipment' ? equipmentInfo(targetItem.item) : { id: isolation.target },
    project: { name: project.project?.name ?? null, site: project.project?.site ?? null, unit: project.project?.unit ?? null },
    generatedAt,
    inputHash,
    labels: labelsOf(project),
    autoNumbered: autoNumberedOf(project),
    sideDescriptions: sideDescriptionsOf(project),
    drawings: isolation.refused ? itemsOf(project, 'drawings').map(drawingSummary) : isolation.drawings,
    layers: { used: [...LAYERS_USED.lototo], notIncluded: layersNotIncluded(project, 'lototo') },
  };
  if (isolation.refused) return { ...doc, dexpiValves: [], issueGroups: groupIssues(isolation.issues, project) };

  const sections = isolation.sections.map((s, i) => ({
    number: i + 1,
    members: s.members,
    boundaries: sectionBoundaries(s.members, project, index),
    drains: s.drains.map((id) => attachmentInfo(index.get(id).item)),
    vents: s.vents.map((id) => attachmentInfo(index.get(id).item)),
    openEnds: s.openEnds,
    overrides: { noDrain: [], noVent: [] },
  }));
  attachOverrides(sections, isolation.issues);

  const isolationPoints = isolation.isolationPoints.map((p) => pointInfo(p, index.get(p.ref).item, project));
  const envelopeEquipment = new Set(isolation.envelope.nodes.filter((id) => index.get(id).collection === 'equipment'));
  const failOpenIds = new Set(isolation.failOpenValves.map((v) => v.ref));
  const energySources = isolation.energySources.map((id) =>
    energyInfo(index.get(id).item, envelopeEquipment, isolationPoints, failOpenIds),
  );
  const lototo = {
    ...doc,
    envelope: isolation.envelope,
    envelopeEquipment: [...envelopeEquipment].sort((a, b) => targetFirst(a, b, isolation.target)),
    isolationPoints,
    energySources,
    failOpenValves: isolation.failOpenValves.map((v) => ({ id: v.ref, energySources: v.energySources })),
    sections,
    additionalEquipment: isolation.additionalEquipment.map((e) => ({ id: e.ref, type: index.get(e.ref).item.type, path: e.path })),
    instruments: isolation.instruments.map((id) => instrumentInfo(index.get(id).item)),
    // Isolation valves whose type was derived from DEXPI: each is confirmed on site.
    dexpiValves: isolation.issues.filter((i) => i.code === DEXPI_VALVE_ISSUE)
      .map((i) => ({ id: i.refs[0], type: i.params.type, sourceType: i.params.sourceType })),
    issueGroups: groupIssues(isolation.issues.filter((i) => i.code !== DEXPI_VALVE_ISSUE), project),
  };
  // A LOTOTO with errors must not be acted on: no steps (CLAUDE.md).
  lototo.steps = lototo.usable ? buildSteps(lototo, isolation, index) : [];
  return lototo;
}

function targetFirst(a, b, targetId) {
  if (a === targetId) return -1;
  if (b === targetId) return 1;
  return compareStrings(a, b);
}

// What an approval needs to remember of a LOTOTO, to show later what changed: the isolation
// points and every issue (code, refs, params), with the number of sections and steps.
export function lototoSummary(doc) {
  const issues = [
    ...(doc.issueGroups ?? []).flatMap((g) => [g.main, ...g.related]),
    ...(doc.dexpiValves ?? []).map((v) => ({ code: DEXPI_VALVE_ISSUE, refs: [v.id], params: { type: v.type, sourceType: v.sourceType } })),
  ].map((i) => ({ code: i.code, refs: [...i.refs], ...(i.params && Object.keys(i.params).length > 0 ? { params: i.params } : {}) }));
  return {
    isolationPoints: (doc.isolationPoints ?? []).map((p) => p.id),
    issues: issues.sort((a, b) => compareStrings(issueKey(a), issueKey(b))),
    sections: (doc.sections ?? []).length,
    steps: (doc.steps ?? []).length,
  };
}

const issueKey = (i) => JSON.stringify([i.code, i.refs, i.params ?? null]);

// Compares a LOTOTO made now with the one that was approved (a stored document with inputHash,
// outputHash, appVersion and summary). The app version does not decide: the outcome does.
//   inputChanged  the input is different: the approval lapses (existing rule)
//   unchanged     same input and same LOTOTO, possibly made with another app version
//   changed       same input, different LOTOTO (other isolation logic): the approval lapses,
//                 with what changed
export function compareWithApproved(approved, current) {
  const versions = { from: approved.appVersion ?? null, to: current.appVersion ?? null };
  if (approved.inputHash !== current.inputHash) return { state: 'inputChanged', ...versions };
  if (approved.outputHash === current.outputHash) return { state: 'unchanged', ...versions };
  const before = approved.summary ?? { isolationPoints: [], issues: [], sections: 0, steps: 0 };
  const after = lototoSummary(current);
  const minus = (a, b, key = (x) => x) => a.filter((x) => !b.some((y) => key(y) === key(x)));
  return {
    state: 'changed',
    ...versions,
    changes: {
      isolationPoints: { added: minus(after.isolationPoints, before.isolationPoints), removed: minus(before.isolationPoints, after.isolationPoints) },
      issues: { added: minus(after.issues, before.issues, issueKey), removed: minus(before.issues, after.issues, issueKey) },
      sections: { before: before.sections, after: after.sections },
      steps: { before: before.steps, after: after.steps },
    },
  };
}

// Approval state of a stored document against the current project hash.
export function approvalState(storedDocument, currentHash) {
  if (!storedDocument || storedDocument.status !== 'approved' || !storedDocument.approval) return 'concept';
  return storedDocument.inputHash === currentHash ? 'approved' : 'approval-void';
}

export function canApprove(lototo) {
  return lototo.usable && !lototo.refused;
}

function buildSteps(lototo, isolation, index) {
  const steps = [{ kind: 'notify' }];
  const equipmentSources = lototo.energySources.filter((s) => s.purpose === 'equipment');
  const powered = isolation.envelope.nodes
    .filter((id) => index.get(id)?.collection === 'equipment')
    .filter((id) => equipmentSources.some((s) => s.feeds.includes(id)))
    .sort((a, b) => targetFirst(a, b, lototo.target.id));

  for (const equipment of powered) steps.push({ kind: 'stop', equipment });
  for (const source of equipmentSources) steps.push({ kind: 'isolateEnergy', source: source.id });
  for (const point of lototo.isolationPoints) {
    if (point.kind === 'blind') steps.push({ kind: 'blind', point: point.id });
    else if (point.actuated) steps.push({ kind: 'closeActuatedValve', point: point.id });
    else steps.push({ kind: 'closeValve', point: point.id });
  }
  for (const valve of lototo.failOpenValves) {
    steps.push({ kind: 'failOpenIsolate', valve: valve.id }, { kind: 'failOpenVerify', valve: valve.id });
  }
  // Locks and tags go on in one step, after everything is closed and switched off.
  steps.push({
    kind: 'lockAndTag',
    points: lototo.isolationPoints.map((p) => p.id),
    sources: lototo.energySources.map((s) => s.id),
  });
  // Vent first: depressurise, and let air in so the section can drain.
  for (const s of lototo.sections) {
    for (const vent of s.vents) steps.push({ kind: 'vent', section: s.number, vent: vent.id });
    for (const terminal of s.openEnds) steps.push({ kind: 'ventOpenEnd', section: s.number, terminal });
    if (s.vents.length === 0 && s.openEnds.length === 0) {
      for (const override of s.overrides.noVent) steps.push({ kind: 'ventOverride', section: s.number, override });
    }
  }
  for (const s of lototo.sections) {
    for (const drain of s.drains) steps.push({ kind: 'drain', section: s.number, drain: drain.id });
    if (s.drains.length === 0) {
      for (const override of s.overrides.noDrain) steps.push({ kind: 'drainOverride', section: s.number, override });
    }
  }
  steps.push({ kind: 'tryOut', checks: tryOutChecks(lototo, powered, equipmentSources, index) });

  // A drain to a closed header does not stay open (CLAUDE.md decision 10).
  let headerDrains = 0;
  for (const s of lototo.sections) {
    const atmosphericVents = [...s.vents.filter((v) => v.destination === 'atmosphere').map((v) => v.id), ...s.openEnds];
    for (const drain of s.drains.filter((d) => HEADER_DESTINATIONS.has(d.destination))) {
      steps.push({ kind: 'closeHeaderDrain', section: s.number, drain: drain.id, vents: atmosphericVents });
      headerDrains += 1;
    }
  }
  steps.push({ kind: 'keepOpen', exceptHeaderDrains: headerDrains > 0 });
  return steps;
}

// Try Out (CLAUDE.md decision 11): a mandatory step, every check signed off with name and date,
// split per kind of energy.
function tryOutChecks(lototo, powered, equipmentSources, index) {
  const checks = [];
  for (const equipment of powered) {
    const kinds = equipmentSources.filter((s) => s.feeds.includes(equipment)).map((s) => s.kind);
    const energy = kinds.includes('electrical') ? 'electrical' : kinds[0];
    const motor = MOTOR_DRIVEN_EQUIPMENT.has(index.get(equipment).item.type);
    // Stored energy is released before the start test, or the test proves nothing.
    for (const kind of STORED_ENERGY_KINDS.filter((k) => kinds.includes(k))) {
      checks.push({ energy: kind, check: 'storedEnergy', equipment });
    }
    checks.push({ energy, check: 'startTest', equipment, motor });
    checks.push({ energy, check: 'controlsOff', equipment });
    if (energy === 'electrical') checks.push({ energy, check: 'voltageTest', equipment });
  }
  // Pressure per section: each section is depressurised separately, so it is verified separately.
  for (const s of lototo.sections) {
    const members = new Set(s.members);
    const gauges = lototo.instruments
      .filter((i) => isPressureGauge(i) && members.has(attachmentMember(index.get(i.id).item, index)))
      .map((i) => i.id);
    checks.push({
      energy: 'pressure',
      check: 'pressure',
      section: s.number,
      gauges,
      vents: s.vents.map((v) => v.id),
      openEnds: s.openEnds,
      ventOverrides: s.vents.length === 0 && s.openEnds.length === 0 ? s.overrides.noVent : [],
    });
  }
  const equipment = lototo.envelopeEquipment;
  checks.push({ energy: 'temperature', check: 'cooled', equipment });
  return checks;
}

// Section member an attachment belongs to: a line id, an equipment side, or a node id.
function attachmentMember(item, index) {
  const host = index.get(item.attachedTo);
  return host?.collection === 'equipment' && host.item.sides ? `${item.attachedTo}#${item.side}` : item.attachedTo;
}

// Follow-up issues are shown under their cause (CLAUDE.md): drain/vent errors of a section
// that runs to an unisolated terminal belong under that path error.
function groupIssues(issues, project) {
  const lines = new Map(itemsOf(project, 'lines').map((l) => [l.id, l]));
  const touches = (members, terminal) =>
    members.some((m) => lines.has(m) && (lines.get(m).from === terminal || lines.get(m).to === terminal));

  const groups = issues.filter((i) => PATH_ISSUES.has(i.code)).map((main) => ({ main, related: [] }));
  const grouped = new Set();
  for (const group of groups) {
    const terminal = group.main.params?.terminal ?? group.main.refs[0];
    for (const candidate of issues) {
      if (SECTION_FOLLOW_UP_ISSUES.has(candidate.code) && !grouped.has(candidate) && touches(candidate.refs, terminal)) {
        group.related.push(candidate);
        grouped.add(candidate);
      }
    }
  }
  // Keep the deterministic issue order; each main issue takes the place of its first occurrence.
  return issues
    .filter((i) => !grouped.has(i))
    .map((i) => groups.find((g) => g.main === i) ?? { main: i, related: [] });
}

function attachOverrides(sections, issues) {
  for (const issue of issues) {
    const kind = OVERRIDE_ISSUES[issue.code];
    if (!kind) continue;
    const section = sections.find((s) => s.members.join('\u0000') === issue.refs.join('\u0000'));
    if (!section) throw new Error(`Override issue for unknown section: ${issue.refs.join(', ')}`);
    section.overrides[kind].push(...issue.params.overrides);
  }
}

function indexItems(project) {
  const index = new Map();
  for (const collection of ID_COLLECTIONS) {
    for (const item of itemsOf(project, collection)) index.set(item.id, { collection, item });
  }
  return index;
}

// Display label per id: the plant tag (never translated), the line number, or the id.
export function labelsOf(project) {
  const labels = {};
  for (const collection of ID_COLLECTIONS) {
    for (const item of itemsOf(project, collection)) {
      const name = collection === 'drawings' ? item.number : item.tag;
      labels[item.id] = typeof name === 'string' && name.trim() !== '' ? name.trim() : item.id;
    }
  }
  return labels;
}

// Ids shown by their automatic number because the item has no tag (T-001, L-001): the LOTOTO
// marks them as not on the drawing.
export function autoNumberedOf(project) {
  return Object.keys(AUTO_NUMBER_PREFIX)
    .flatMap((collection) => itemsOf(project, collection).filter((item) => isAutoNumbered(collection, item)).map((item) => item.id))
    .sort(compareStrings);
}

// Description per equipment side ("<equipment>#<side>"), the fallback name of a side whose id
// has no glossary term.
export function sideDescriptionsOf(project) {
  const descriptions = {};
  for (const equipment of itemsOf(project, 'equipment')) {
    for (const side of equipment.sides ?? []) descriptions[`${equipment.id}#${side.id}`] = side.description ?? null;
  }
  return descriptions;
}

// Nodes just outside a section, i.e. the splitters and isolation points that bound it, so a
// section can be named "between HV-101 and NRV-101".
function sectionBoundaries(members, project, index) {
  const inSection = new Set(members);
  const memberKey = (node, side) => (index.get(node)?.item.sides && side !== undefined ? `${node}#${side}` : node);
  const outside = new Set();
  for (const line of itemsOf(project, 'lines')) {
    if (!inSection.has(line.id)) continue;
    if (!inSection.has(memberKey(line.from, line.fromSide))) outside.add(line.from);
    if (!inSection.has(memberKey(line.to, line.toSide))) outside.add(line.to);
  }
  return [...outside].sort(compareStrings);
}

function equipmentInfo(item) {
  return { id: item.id, type: item.type, description: item.description ?? null };
}

function attachmentInfo(item) {
  return { id: item.id, destination: item.destination, description: item.description ?? null };
}

function instrumentInfo(item) {
  return { id: item.id, type: item.type, alarms: item.alarms ?? [], interlocks: item.interlocks ?? [] };
}

function pointInfo(point, item, project) {
  const actuated = point.kind === 'valve' && item.isolationOverride?.canIsolate === true;
  return {
    id: point.ref,
    kind: point.kind,
    type: item.type,
    body: item.body ?? null,
    description: item.description ?? null,
    action: point.action,
    actuated,
    mechanicalLock: actuated ? item.isolationOverride.mechanicalLock ?? null : null,
    actuatorSources: actuated
      ? itemsOf(project, 'energySources').filter((s) => s.feeds.includes(point.ref)).map((s) => s.id).sort(compareStrings)
      : [],
    via: point.via,
  };
}

// Why a source is in this LOTOTO decides which step isolates it.
function energyInfo(source, envelopeEquipment, isolationPoints, failOpenIds) {
  let purpose;
  if (source.feeds.some((id) => envelopeEquipment.has(id))) purpose = 'equipment';
  else if (isolationPoints.some((p) => p.actuatorSources.includes(source.id))) purpose = 'isolation-point-actuator';
  else if (source.feeds.some((id) => failOpenIds.has(id))) purpose = 'fail-open-actuator';
  else throw new Error(`Energy source ${source.id} has no purpose in this LOTOTO`);
  return {
    id: source.id,
    kind: source.kind,
    rating: source.rating ?? null,
    device: source.isolationDevice ?? null,
    feeds: [...source.feeds].sort(compareStrings),
    purpose,
  };
}
