// Builds a language-neutral draft LOTO document from the isolation result.
// The document holds ids, enum values and issue codes only; text comes from the renderer and
// i18n. Steps follow the order fixed in CLAUDE.md "Eisen voor de LOTO-weergave".
// Status is always CONCEPT; approval is tracked separately against the input hash.
import { layersNotIncluded, LAYERS_USED } from './completeness.js';
import { inputHash as computeInputHash } from './hash.js';
import { generateIsolation } from './isolation.js';
import { HEADER_DESTINATIONS, ID_COLLECTIONS, itemsOf } from './model.js';
import { compareStrings } from './order.js';

export const LOTO_FORMAT = 'loto/1';

const DRAWING_FIELDS = ['id', 'number', 'title', 'revision', 'revisionDate', 'asBuiltVerifiedBy', 'asBuiltVerifiedOn'];
const PATH_ISSUES = new Set(['E_PSV_OUTLET_NOT_ISOLATED', 'E_UNISOLATED_PATH']);
const SECTION_FOLLOW_UP_ISSUES = new Set(['E_NO_DRAIN', 'E_NO_VENT']);
const OVERRIDE_ISSUES = { W_NO_DRAIN_OVERRIDDEN: 'noDrain', W_NO_VENT_OVERRIDDEN: 'noVent' };
const MOTOR_DRIVEN_EQUIPMENT = new Set(['pump', 'compressor', 'fan', 'agitator']);

export async function generateLoto(project, targetId, schema, { generatedAt }) {
  const isolation = generateIsolation(project, targetId, schema);
  return buildLoto(project, isolation, { generatedAt, inputHash: await computeInputHash(project) });
}

export function buildLoto(project, isolation, { generatedAt, inputHash }) {
  const index = indexItems(project);
  const targetItem = index.get(isolation.target);
  const doc = {
    format: LOTO_FORMAT,
    status: 'CONCEPT',
    refused: isolation.refused,
    usable: isolation.ok && !isolation.refused,
    target: targetItem?.collection === 'equipment' ? equipmentInfo(targetItem.item) : { id: isolation.target },
    project: { name: project.project?.name ?? null, site: project.project?.site ?? null, unit: project.project?.unit ?? null },
    generatedAt,
    inputHash,
    labels: labelsOf(project),
    drawings: isolation.refused ? itemsOf(project, 'drawings').map(drawingInfo) : isolation.drawings,
    layers: { used: [...LAYERS_USED.loto], notIncluded: layersNotIncluded(project, 'loto') },
  };
  if (isolation.refused) return { ...doc, issueGroups: groupIssues(isolation.issues, project) };

  const sections = isolation.sections.map((s, i) => ({
    number: i + 1,
    members: s.members,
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
  const loto = {
    ...doc,
    isolationPoints,
    energySources,
    failOpenValves: isolation.failOpenValves.map((v) => ({ id: v.ref, energySources: v.energySources })),
    sections,
    additionalEquipment: isolation.additionalEquipment.map((e) => ({ id: e.ref, type: index.get(e.ref).item.type, path: e.path })),
    instruments: isolation.instruments.map((id) => instrumentInfo(index.get(id).item)),
    issueGroups: groupIssues(isolation.issues, project),
  };
  // A LOTO with errors must not be acted on: no steps (CLAUDE.md).
  loto.steps = loto.usable ? buildSteps(loto, isolation, index) : [];
  return loto;
}

// Approval state of a stored document against the current project hash.
export function approvalState(storedDocument, currentHash) {
  if (!storedDocument || storedDocument.status !== 'approved' || !storedDocument.approval) return 'concept';
  return storedDocument.inputHash === currentHash ? 'approved' : 'approval-void';
}

export function canApprove(loto) {
  return loto.usable && !loto.refused;
}

function buildSteps(loto, isolation, index) {
  const steps = [{ kind: 'notify' }];
  const equipmentSources = loto.energySources.filter((s) => s.purpose === 'equipment');
  const powered = isolation.envelope.nodes
    .filter((id) => index.get(id)?.collection === 'equipment')
    .filter((id) => equipmentSources.some((s) => s.feeds.includes(id)))
    .sort((a, b) => (a === loto.target.id ? -1 : b === loto.target.id ? 1 : compareStrings(a, b)));

  for (const equipment of powered) steps.push({ kind: 'stop', equipment });
  for (const source of equipmentSources) steps.push({ kind: 'isolateEnergy', source: source.id });
  for (const point of loto.isolationPoints) {
    if (point.kind === 'blind') steps.push({ kind: 'blind', point: point.id });
    else if (point.actuated) steps.push({ kind: 'closeActuatedValve', point: point.id });
    else steps.push({ kind: 'closeValve', point: point.id });
  }
  for (const valve of loto.failOpenValves) {
    steps.push({ kind: 'failOpenIsolate', valve: valve.id }, { kind: 'failOpenVerify', valve: valve.id });
  }
  // Locks and tags go on in one step, after everything is closed and switched off.
  steps.push({
    kind: 'lockAndTag',
    points: loto.isolationPoints.map((p) => p.id),
    sources: loto.energySources.map((s) => s.id),
  });
  // Vent first: depressurise, and let air in so the section can drain.
  for (const s of loto.sections) {
    for (const vent of s.vents) steps.push({ kind: 'vent', section: s.number, vent: vent.id });
    for (const terminal of s.openEnds) steps.push({ kind: 'ventOpenEnd', section: s.number, terminal });
    if (s.vents.length === 0 && s.openEnds.length === 0) {
      for (const override of s.overrides.noVent) steps.push({ kind: 'ventOverride', section: s.number, override });
    }
  }
  for (const s of loto.sections) {
    for (const drain of s.drains) steps.push({ kind: 'drain', section: s.number, drain: drain.id });
    if (s.drains.length === 0) {
      for (const override of s.overrides.noDrain) steps.push({ kind: 'drainOverride', section: s.number, override });
    }
  }
  // Zero energy: start test and pressure inside the envelope at zero.
  for (const equipment of powered) {
    const type = index.get(equipment).item.type;
    steps.push({
      kind: 'verifyNoStart',
      equipment,
      motor: MOTOR_DRIVEN_EQUIPMENT.has(type),
      electrical: equipmentSources.some((s) => s.feeds.includes(equipment) && s.kind === 'electrical'),
    });
  }
  const pressureInstruments = loto.instruments.filter((i) => i.type.toUpperCase().startsWith('P')).map((i) => i.id);
  steps.push(pressureInstruments.length > 0 ? { kind: 'verifyPressure', instruments: pressureInstruments } : { kind: 'verifyNoFlow' });

  // A drain to a closed header does not stay open (CLAUDE.md decision 10).
  let headerDrains = 0;
  for (const s of loto.sections) {
    const atmosphericVents = [...s.vents.filter((v) => v.destination === 'atmosphere').map((v) => v.id), ...s.openEnds];
    for (const drain of s.drains.filter((d) => HEADER_DESTINATIONS.has(d.destination))) {
      steps.push({ kind: 'closeHeaderDrain', section: s.number, drain: drain.id, vents: atmosphericVents });
      headerDrains += 1;
    }
  }
  steps.push({ kind: 'keepOpen', exceptHeaderDrains: headerDrains > 0 });
  return steps;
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
function labelsOf(project) {
  const labels = {};
  for (const collection of ID_COLLECTIONS) {
    for (const item of itemsOf(project, collection)) {
      const name = collection === 'drawings' ? item.number : item.tag;
      labels[item.id] = typeof name === 'string' && name.trim() !== '' ? name.trim() : item.id;
    }
  }
  return labels;
}

function equipmentInfo(item) {
  return { id: item.id, type: item.type, description: item.description ?? null };
}

function drawingInfo(d) {
  return Object.fromEntries(DRAWING_FIELDS.filter((f) => d[f] !== undefined).map((f) => [f, d[f]]));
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

// Why a source is in this LOTO decides which step isolates it.
function energyInfo(source, envelopeEquipment, isolationPoints, failOpenIds) {
  let purpose;
  if (source.feeds.some((id) => envelopeEquipment.has(id))) purpose = 'equipment';
  else if (isolationPoints.some((p) => p.actuatorSources.includes(source.id))) purpose = 'isolation-point-actuator';
  else if (source.feeds.some((id) => failOpenIds.has(id))) purpose = 'fail-open-actuator';
  else throw new Error(`Energy source ${source.id} has no purpose in this LOTO`);
  return {
    id: source.id,
    kind: source.kind,
    rating: source.rating ?? null,
    device: source.isolationDevice ?? null,
    feeds: [...source.feeds].sort(compareStrings),
    purpose,
  };
}
