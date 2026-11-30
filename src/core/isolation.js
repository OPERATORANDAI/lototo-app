// Deterministic isolation algorithm: starting from a target equipment, find every flow path
// out of it and the isolation points that close those paths. See CLAUDE.md
// "Isolatie-algoritme (MVP)" and "Vastgelegde beslissingen veiligheidslogica".
// AI never takes part in this logic.
//
// Never fails silently: every path or element that cannot be resolved becomes an explicit
// issue, and a project that fails validation produces no isolation list at all.
import { buildGraph } from './graph.js';
import { ERROR, INFO, WARNING, hasErrors, issue, sortIssues } from './issues.js';
import { ATTACHMENT_COLLECTIONS, HEADER_DESTINATIONS, NODE_COLLECTIONS, drawingSummary, isPressureGauge, itemsOf } from './model.js';
import { compareStrings } from './order.js';
import { validateProject } from './validate.js';
import { canIsolate, isFailOpenActuated, splitsSections } from './valve-rules.js';

// Equipment that cannot exist without an energy supply (CLAUDE.md decision 4).
const ENERGY_REQUIRED_EQUIPMENT = new Set(['pump', 'compressor', 'fan', 'agitator', 'electric-heater']);

// Each section needs a drain and a vent (CLAUDE.md decisions 3 and 7). An open end to
// atmosphere counts as a vent, never as a drain (decision 9).
const SECTION_RULES = [
  { override: 'noDrain', satisfiedBy: ['drains'], missing: 'E_NO_DRAIN', overridden: 'W_NO_DRAIN_OVERRIDDEN' },
  { override: 'noVent', satisfiedBy: ['vents', 'openEnds'], missing: 'E_NO_VENT', overridden: 'W_NO_VENT_OVERRIDDEN' },
];

const sorted = (values) => [...values].sort(compareStrings);
const isBlank = (value) => typeof value !== 'string' || value.trim() === '';

export function generateIsolation(project, targetId, schema) {
  const validation = validateProject(project, schema);
  if (hasErrors(validation)) return refuse(targetId, validation);

  const graph = buildGraph(project);
  if (!graph.hasNode(targetId)) {
    return refuse(targetId, [...validation, issue(ERROR, 'E_TARGET_NOT_FOUND', [targetId])]);
  }
  if (graph.node(targetId).kind !== 'equipment') {
    return refuse(targetId, [...validation, issue(ERROR, 'E_TARGET_NOT_EQUIPMENT', [targetId])]);
  }

  const issues = [...validation];
  const feeding = energyFeeds(project);
  const walk = traverse(graph, targetId);
  checkConnections(graph, walk, targetId, issues);
  const { points, internal } = classifyIsolators(graph, walk, issues);
  const additionalEquipment = checkInsideNodes(graph, walk, targetId, issues);
  checkTerminals(graph, walk, issues);
  checkUntagged(graph, walk, targetId, points, internal, issues);
  const { energySources, failOpenValves } = collectEnergySources(graph, walk, points, feeding, issues);
  const { sections, instruments } = buildSections(project, graph, walk, targetId, feeding, issues);
  checkImported(project, graph, walk, points, instruments, issues);

  const drains = sorted(sections.flatMap((s) => s.drains));
  const vents = sorted(sections.flatMap((s) => s.vents));
  const openEnds = sorted(sections.flatMap((s) => s.openEnds));
  const allIssues = sortIssues(issues);
  return {
    ok: !hasErrors(allIssues),
    refused: false,
    status: 'CONCEPT',
    target: targetId,
    isolationPoints: points,
    internalIsolators: internal,
    envelope: { nodes: sorted(walk.inside), lines: sorted(walk.envelopeLines) },
    sections,
    additionalEquipment,
    drains,
    vents,
    openEnds,
    instruments,
    energySources,
    failOpenValves,
    drawings: touchedDrawings(project, walk, points, [...drains, ...vents, ...instruments]),
    issues: allIssues,
  };
}

// A refusal never carries an isolation list, so nobody can act on half a result.
function refuse(targetId, issues) {
  return { ok: false, refused: true, status: 'CONCEPT', target: targetId, issues: sortIssues(issues) };
}

function roleOf(node) {
  switch (node.kind) {
    case 'equipment':
    case 'junction':
    case 'terminal':
      return node.kind;
    case 'blind':
      return 'isolator';
    case 'valve':
      return canIsolate(node.item) ? 'isolator' : 'pass-through';
    default:
      throw new Error(`Unknown node kind: ${node.kind}`);
  }
}

// Breadth-first search over the undirected graph. A path stops at the first isolator; equipment
// sides are ignored here, so the envelope grows over every side (CLAUDE.md decision 5).
// Each line is traversed once and each node enqueued once, so this always terminates.
function traverse(graph, targetId) {
  const inside = new Set([targetId]);
  const parent = new Map([[targetId, null]]);
  const envelopeLines = new Set();
  const isolatorHits = new Map(); // isolator id -> ids of lines reaching it from inside
  const terminalHits = []; // { terminal, from, line }
  const queue = [targetId];

  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const { line, neighbour } of graph.edges(current)) {
      if (envelopeLines.has(line)) continue;
      envelopeLines.add(line);
      if (inside.has(neighbour)) continue;

      const role = roleOf(graph.node(neighbour));
      if (role === 'isolator') {
        if (!isolatorHits.has(neighbour)) isolatorHits.set(neighbour, new Set());
        isolatorHits.get(neighbour).add(line);
      } else if (role === 'terminal') {
        terminalHits.push({ terminal: neighbour, from: current, line });
      } else {
        inside.add(neighbour);
        parent.set(neighbour, current);
        queue.push(neighbour);
      }
    }
  }
  return { inside, parent, envelopeLines, isolatorHits, terminalHits };
}

function pathTo(walk, id) {
  const path = [];
  for (let node = id; node !== null; node = walk.parent.get(node)) path.push(node);
  return path.reverse();
}

// Connection counts per element, see CLAUDE.md "Verbindingsregels".
function checkConnections(graph, walk, targetId, issues) {
  const expect = (id, min, max) => {
    const degree = graph.degree(id);
    if (degree < min) issues.push(issue(ERROR, 'E_MISSING_CONNECTION', [id], { degree, expected: min }));
    if (degree > max) issues.push(issue(ERROR, 'E_TOO_MANY_CONNECTIONS', [id], { degree, expected: max }));
  };

  for (const id of walk.inside) {
    const { kind } = graph.node(id);
    if (kind === 'valve') expect(id, 2, 2);
    else if (kind === 'junction') expect(id, 2, Infinity);
  }
  if (graph.degree(targetId) === 0) issues.push(issue(WARNING, 'W_NO_PROCESS_CONNECTIONS', [targetId]));

  for (const id of walk.isolatorHits.keys()) {
    const { kind, item } = graph.node(id);
    if (kind === 'blind') {
      if (item.type === 'blind-flange') expect(id, 1, 1);
      else expect(id, 2, 2);
    } else {
      expect(id, 1, 2);
      if (graph.degree(id) === 1) issues.push(issue(WARNING, 'W_ISOLATOR_OPEN_END', [id]));
    }
  }

  for (const id of new Set(walk.terminalHits.map((hit) => hit.terminal))) expect(id, 1, 1);
}

// An isolator reached from inside on every one of its connections lies inside the envelope:
// closing it isolates nothing from outside, so it is not an isolation point.
function classifyIsolators(graph, walk, issues) {
  const points = [];
  const internal = [];
  for (const id of sorted(walk.isolatorHits.keys())) {
    const via = sorted(walk.isolatorHits.get(id));
    const degree = graph.degree(id);
    if (degree >= 2 && via.length === degree) {
      internal.push(id);
      issues.push(issue(INFO, 'I_ISOLATOR_INSIDE_ENVELOPE', [id]));
      continue;
    }
    const { kind } = graph.node(id);
    points.push({ ref: id, kind, action: kind === 'blind' ? 'blind' : 'close-lock-tag', via });
  }
  if (points.length > 0) issues.push(issue(INFO, 'I_SINGLE_BLOCK_ONLY', points.map((p) => p.ref)));
  return { points, internal };
}

function checkInsideNodes(graph, walk, targetId, issues) {
  const additionalEquipment = [];
  for (const id of sorted(walk.inside)) {
    const { kind, item } = graph.node(id);
    if (kind === 'valve') {
      if (item.type === 'unknown') {
        issues.push(issue(ERROR, 'E_UNKNOWN_VALVE_TYPE', [id], { sourceType: item.sourceType ?? null }));
      } else {
        issues.push(issue(INFO, 'I_NOT_AN_ISOLATION_POINT', [id], { type: item.type }));
      }
    } else if (kind === 'equipment') {
      if (id !== targetId) {
        const path = pathTo(walk, id);
        additionalEquipment.push({ ref: id, path });
        issues.push(issue(WARNING, 'W_OTHER_EQUIPMENT_IN_ENVELOPE', [id], { path }));
      }
      // Without sides, a drain or vent on one side would silently count for the other
      // (CLAUDE.md decision 5).
      if (item.type === 'heat-exchanger' && !item.sides) {
        issues.push(issue(ERROR, 'E_SIDES_NOT_DEFINED', [id]));
      }
    }
  }
  return additionalEquipment;
}

// Reaching a terminal means a path leaves the envelope without an isolation point.
function checkTerminals(graph, walk, issues) {
  for (const { terminal, from } of walk.terminalHits) {
    const path = [...pathTo(walk, from), terminal];
    const reliefValves = path.filter((id) => {
      const { kind, item } = graph.node(id);
      return kind === 'valve' && item.type === 'safety';
    });
    if (graph.node(terminal).item.kind === 'atmosphere') {
      issues.push(issue(WARNING, 'W_OPEN_TO_ATMOSPHERE', [terminal], { path }));
    } else if (reliefValves.length > 0) {
      issues.push(issue(ERROR, 'E_PSV_OUTLET_NOT_ISOLATED', reliefValves, { terminal, path }));
    } else {
      issues.push(issue(ERROR, 'E_UNISOLATED_PATH', [terminal], { path }));
    }
  }
}

// An item without a tag is not on the drawing under any name; the app shows it by its automatic
// number (T-001, V-001, ...). Within the envelope that is a warning that says where it sits, so it
// is identified on site and labelled temporarily before the LOTOTO is relied on. An isolation
// point or the target itself without a tag is an error: a lock and tag cannot go on something that
// cannot be identified (CLAUDE.md step 7, decision of the user 2026-10-26). The DEXPI number of the
// item on its line (C5) is given as a help to find it on the drawing.
function checkUntagged(graph, walk, targetId, points, internal, issues) {
  const location = (id) => {
    const edges = graph.edges(id);
    return { lines: sorted(new Set(edges.map((e) => e.line))), between: sorted(new Set(edges.map((e) => e.neighbour))) };
  };
  if (isBlank(graph.node(targetId).item.tag)) issues.push(issue(ERROR, 'E_UNTAGGED_TARGET', [targetId], location(targetId)));
  for (const { ref } of points) {
    const { item } = graph.node(ref);
    if (!isBlank(item.tag)) continue;
    if (isBlank(item.sourceNumber)) issues.push(issue(ERROR, 'E_UNTAGGED_ISOLATION_POINT', [ref], location(ref)));
    else issues.push(issue(ERROR, 'E_UNTAGGED_ISOLATION_POINT_NUMBERED', [ref], { ...location(ref), number: item.sourceNumber }));
  }
  const reachedTerminals = walk.terminalHits.map((hit) => hit.terminal);
  for (const id of sorted(new Set([...walk.inside, ...internal, ...reachedTerminals]))) {
    if (id === targetId) continue;
    const { kind, item } = graph.node(id);
    if (!isBlank(item.tag)) continue;
    if (kind === 'junction') issues.push(issue(WARNING, 'W_UNTAGGED_JUNCTION', [id], location(id)));
    else issues.push(issue(WARNING, 'W_UNTAGGED_ITEM', [id], location(id)));
  }
  for (const id of sorted(walk.envelopeLines)) {
    const line = graph.line(id);
    if (isBlank(line.tag)) issues.push(issue(WARNING, 'W_UNTAGGED_LINE', [id], { between: [line.from, line.to] }));
  }
}

// What a DEXPI import derived and the user has not set: the type of each isolation valve is
// confirmed on site, one tick box per valve (decision of the user 2026-10-26: no general "correct"
// button, so the valves are never ticked off all at once); equipment whose DEXPI class has no
// matching type is "other", and its energy sources are checked by hand. An instrument that DEXPI
// put on a valve, blind or terminal was placed on a line of it: on which side it sits is checked
// on site, one tick box per instrument (a pressure gauge on the wrong side of a valve can read
// 0 bar while the other section is still under pressure; decision of the user 2026-11-30).
function checkImported(project, graph, walk, points, instruments, issues) {
  const inEnvelope = new Set(instruments);
  for (const item of itemsOf(project, 'instruments')) {
    if (!inEnvelope.has(item.id) || !item.placedFromDexpi) continue;
    issues.push(issue(WARNING, 'W_INSTRUMENT_MOVED_FROM_DEXPI', [item.id], { from: item.placedFromDexpi.from, line: item.attachedTo }));
  }
  for (const { ref, kind } of points) {
    const { item } = graph.node(ref);
    if (kind === 'valve' && item.typeFromDexpi === true) {
      issues.push(issue(WARNING, 'W_VALVE_TYPE_FROM_DEXPI', [ref], { type: item.type, sourceType: item.sourceType ?? null }));
    }
  }
  for (const id of sorted(walk.inside)) {
    const { kind, item } = graph.node(id);
    if (kind === 'equipment' && item.type === 'other' && !isBlank(item.sourceType)) {
      issues.push(issue(WARNING, 'W_EQUIPMENT_TYPE_FROM_DEXPI', [id], { sourceType: item.sourceType }));
    }
  }
}

// id -> energy sources feeding it; empty list when none.
function energyFeeds(project) {
  const sources = itemsOf(project, 'energySources');
  return (id) => sources.filter((s) => s.feeds.includes(id));
}

function collectEnergySources(graph, walk, points, feeding, issues) {
  const collected = new Map();
  const add = (source) => {
    if (collected.has(source.id)) return;
    collected.set(source.id, source);
    if (!source.isolationDevice) issues.push(issue(ERROR, 'E_ENERGY_NOT_ISOLATABLE', [source.id]));
  };

  for (const id of sorted(walk.inside)) {
    const { kind, item } = graph.node(id);
    if (kind !== 'equipment') continue;
    const sources = feeding(id);
    if (sources.length === 0 && ENERGY_REQUIRED_EQUIPMENT.has(item.type)) {
      issues.push(issue(ERROR, 'E_NO_ENERGY_SOURCE', [id], { type: item.type }));
    }
    sources.forEach(add);
  }

  // Actuated valve accepted as isolation point (CLAUDE.md decision 1): its actuator energy
  // must be isolatable and the valve mechanically secured.
  for (const point of points) {
    const { kind, item } = graph.node(point.ref);
    if (kind !== 'valve' || item.isolationOverride?.canIsolate !== true) continue;
    issues.push(issue(WARNING, 'W_ACTUATED_ISOLATION', [point.ref]));
    if (isBlank(item.isolationOverride.mechanicalLock)) {
      issues.push(issue(ERROR, 'E_OVERRIDE_INCOMPLETE', [point.ref], { field: 'mechanicalLock' }));
    }
    const sources = feeding(point.ref);
    if (sources.length === 0) issues.push(issue(ERROR, 'E_ACTUATOR_ENERGY_MISSING', [point.ref]));
    sources.forEach(add);
  }

  // A fail-open valve only joins the sections around it when its actuator energy is
  // registered and isolated in the LOTOTO, so that it actually opens (CLAUDE.md decision 7).
  const failOpenValves = [];
  for (const id of sorted(walk.inside)) {
    const { kind, item } = graph.node(id);
    if (kind !== 'valve' || !isFailOpenActuated(item)) continue;
    const sources = feeding(id);
    if (sources.length === 0) {
      issues.push(issue(INFO, 'I_FAIL_OPEN_NOT_CREDITED', [id]));
      continue;
    }
    failOpenValves.push({ ref: id, energySources: sorted(sources.map((s) => s.id)) });
    sources.forEach(add);
  }

  return { energySources: sorted(collected.keys()), failOpenValves };
}

// Sections: connected parts of the envelope once the splitters are taken out (CLAUDE.md
// decision 7). Members are line ids, node ids, and "<equipment>#<side>" for equipment sides.
function buildSections(project, graph, walk, targetId, feeding, issues) {
  const isSplitter = (id) => {
    const { kind, item } = graph.node(id);
    return kind === 'valve' && splitsSections(item, feeding(id).length > 0);
  };
  const memberOf = (nodeId, side) => (graph.node(nodeId).item.sides ? `${nodeId}#${side}` : nodeId);

  const sets = new DisjointSets();
  for (const id of walk.inside) {
    if (isSplitter(id)) continue;
    const { item } = graph.node(id);
    if (item.sides) item.sides.forEach((side) => sets.add(memberOf(id, side.id)));
    else sets.add(id);
  }
  for (const lineId of walk.envelopeLines) {
    sets.add(lineId);
    const line = graph.line(lineId);
    for (const [end, side] of [[line.from, line.fromSide], [line.to, line.toSide]]) {
      if (walk.inside.has(end) && !isSplitter(end)) sets.union(lineId, memberOf(end, side));
    }
  }

  const sections = sets
    .groups()
    .map((members) => ({ members: sorted(members), drains: [], vents: [], openEnds: [] }))
    .sort((a, b) => compareStrings(a.members[0], b.members[0]));
  const sectionIndex = new Map();
  sections.forEach((section, i) => section.members.forEach((m) => sectionIndex.set(m, i)));
  const sectionOfAttachment = (a) =>
    sectionIndex.get(graph.hasNode(a.attachedTo) ? memberOf(a.attachedTo, a.side) : a.attachedTo);

  const headerDrains = sections.map(() => []);
  const atmosphericVents = sections.map(() => 0);
  for (const collection of ['drains', 'vents']) {
    for (const point of itemsOf(project, collection)) {
      const i = sectionOfAttachment(point);
      if (i === undefined) continue;
      sections[i][collection].push(point.id);
      if (HEADER_DESTINATIONS.has(point.destination)) {
        issues.push(issue(WARNING, 'W_BACKFLOW_FROM_HEADER', [point.id], { destination: point.destination }));
        if (collection === 'drains') headerDrains[i].push(point.id);
      }
      if (collection === 'vents' && point.destination === 'atmosphere') atmosphericVents[i] += 1;
    }
  }
  for (const { terminal, line } of walk.terminalHits) {
    if (graph.node(terminal).item.kind === 'atmosphere') sections[sectionIndex.get(line)].openEnds.push(terminal);
  }
  sections.forEach((section, i) => {
    section.drains.sort(compareStrings);
    section.vents.sort(compareStrings);
    section.openEnds = sorted(new Set(section.openEnds));
    // A drain to a closed header is closed again after draining; the section must then stay
    // monitored through a vent to atmosphere (CLAUDE.md decision 10). An override does not count.
    if (headerDrains[i].length > 0 && atmosphericVents[i] === 0 && section.openEnds.length === 0) {
      issues.push(issue(ERROR, 'E_NO_ATMOSPHERIC_VENT', section.members, { drains: sorted(headerDrains[i]) }));
    }
  });
  const instrumentsInEnvelope = itemsOf(project, 'instruments').filter((a) => sectionOfAttachment(a) !== undefined);
  const instruments = sorted(instrumentsInEnvelope.map((a) => a.id));
  if (instruments.length > 0) issues.push(issue(INFO, 'I_INSTRUMENTS_AFFECTED', instruments));

  // Without a pressure gauge, "no discharge at the vent" is the only evidence of zero pressure,
  // and a blocked vent shows the same (CLAUDE.md decision 11). The approver must see this.
  const sectionsWithGauge = new Set(instrumentsInEnvelope.filter(isPressureGauge).map(sectionOfAttachment));
  sections.forEach((section, i) => {
    if (!sectionsWithGauge.has(i)) issues.push(issue(WARNING, 'W_NO_PRESSURE_GAUGE', section.members));
  });

  // Overrides of the target only; an override that does not resolve to a section of this
  // envelope is invalid or stale and never silently ignored.
  const accepted = Object.fromEntries(SECTION_RULES.map((r) => [r.override, new Map()]));
  const target = graph.node(targetId).item;
  for (const rule of SECTION_RULES) {
    for (const o of target.lototoOverrides?.[rule.override] ?? []) {
      const member = graph.hasNode(o.section) ? memberOf(o.section, o.side) : o.section;
      const i = sectionIndex.get(member);
      if (i === undefined) {
        issues.push(issue(ERROR, 'E_OVERRIDE_SECTION_INVALID', [targetId], {
          override: rule.override, section: o.section, side: o.side ?? null,
        }));
        continue;
      }
      if (!accepted[rule.override].has(i)) accepted[rule.override].set(i, []);
      accepted[rule.override].get(i).push({ method: o.method, by: o.by, on: o.on });
    }
  }

  sections.forEach((section, i) => {
    for (const rule of SECTION_RULES) {
      const overrides = accepted[rule.override].get(i);
      if (rule.satisfiedBy.some((key) => section[key].length > 0)) {
        if (overrides) issues.push(issue(INFO, 'I_OVERRIDE_NOT_NEEDED', section.members, { override: rule.override }));
      } else if (overrides) {
        issues.push(issue(WARNING, rule.overridden, section.members, { overrides }));
      } else {
        issues.push(issue(ERROR, rule.missing, section.members));
      }
    }
  });

  return { sections, instruments };
}

function touchedDrawings(project, walk, points, attachmentIds) {
  const drawingOf = new Map();
  for (const collection of [...Object.keys(NODE_COLLECTIONS), 'lines', ...Object.keys(ATTACHMENT_COLLECTIONS)]) {
    for (const item of itemsOf(project, collection)) drawingOf.set(item.id, item.drawing);
  }
  const ids = [
    ...walk.inside,
    ...walk.envelopeLines,
    ...points.map((p) => p.ref),
    ...walk.terminalHits.map((hit) => hit.terminal),
    ...attachmentIds,
  ];
  const drawingIds = new Set(ids.map((id) => drawingOf.get(id)));
  return itemsOf(project, 'drawings')
    .filter((d) => drawingIds.has(d.id))
    .sort((a, b) => compareStrings(a.id, b.id))
    .map(drawingSummary);
}

class DisjointSets {
  #parent = new Map();

  add(x) {
    if (!this.#parent.has(x)) this.#parent.set(x, x);
  }

  find(x) {
    if (!this.#parent.has(x)) throw new Error(`Unknown section member: ${x}`);
    let root = x;
    while (this.#parent.get(root) !== root) root = this.#parent.get(root);
    while (x !== root) {
      const next = this.#parent.get(x);
      this.#parent.set(x, root);
      x = next;
    }
    return root;
  }

  // Both members must already exist: a missing one means an unresolved side or node,
  // which must throw rather than silently create a new section.
  union(a, b) {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA !== rootB) this.#parent.set(rootB, rootA);
  }

  groups() {
    const groups = new Map();
    for (const x of this.#parent.keys()) {
      const root = this.find(x);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(x);
    }
    return [...groups.values()];
  }
}
