// Project validation that runs before any output is generated.
// Any issue with severity error means: refuse generation, produce no isolation list.
// See CLAUDE.md "Vastgelegde beslissingen veiligheidslogica".
import { validateAgainstSchema } from './schema-check.js';
import { ERROR, WARNING, issue, sortIssues } from './issues.js';
import { ATTACHMENT_COLLECTIONS, ID_COLLECTIONS, NODE_COLLECTIONS, hasPidData, itemsOf } from './model.js';
import { ACTUATED_VALVE_TYPES, isOverrideAllowed } from './valve-rules.js';

const PID_REQUIRED_FIELDS = ['revision', 'revisionDate', 'asBuiltVerifiedBy', 'asBuiltVerifiedOn'];
const ATTACHABLE_KINDS = new Set(['equipment', 'junction', 'line']);
const TAGGED_COLLECTIONS = [
  ...Object.keys(NODE_COLLECTIONS),
  ...Object.keys(ATTACHMENT_COLLECTIONS),
  'energySources',
];

// Order: schema, then P&ID presence, then P&ID metadata and structure together.
// The early returns avoid a flood of follow-up errors that would hide the cause.
export function validateProject(project, schema) {
  const schemaErrors = validateAgainstSchema(project, schema);
  if (schemaErrors.length > 0) {
    return sortIssues(schemaErrors.map((e) => issue(ERROR, 'E_SCHEMA', [], e)));
  }
  if (!hasPidData(project)) return [issue(ERROR, 'E_NO_PID')];
  return inFieldOrder(sortIssues([...checkPidMetadata(project), ...checkDates(project), ...checkStructure(project)]));
}

// Missing drawing data is listed in the order of the form (revision first), not alphabetically.
function inFieldOrder(issues) {
  const rank = (i) => (i.code === 'E_PID_METADATA_INCOMPLETE' ? PID_REQUIRED_FIELDS.indexOf(i.params.field) : 0);
  const sameGroup = (a, b) => a.code === b.code && a.refs.join('\u0000') === b.refs.join('\u0000');
  const result = [...issues];
  for (let i = 1; i < result.length; i++) {
    for (let j = i; j > 0 && sameGroup(result[j - 1], result[j]) && rank(result[j - 1]) > rank(result[j]); j--) {
      [result[j - 1], result[j]] = [result[j], result[j - 1]];
    }
  }
  return result;
}

function checkPidMetadata(project) {
  const issues = [];
  for (const drawing of itemsOf(project, 'drawings')) {
    for (const field of PID_REQUIRED_FIELDS) {
      if (isBlank(drawing[field])) {
        issues.push(issue(ERROR, 'E_PID_METADATA_INCOMPLETE', [drawing.id], { field }));
      }
    }
    // A number proposed from the file name stays a warning for the approver until checked.
    if (drawing.numberFromFileName === true) issues.push(issue(WARNING, 'W_DRAWING_NUMBER_UNCHECKED', [drawing.id]));
  }
  return issues;
}

function* dateFields(project) {
  for (const d of itemsOf(project, 'drawings')) {
    yield [d.id, 'revisionDate', d.revisionDate];
    yield [d.id, 'asBuiltVerifiedOn', d.asBuiltVerifiedOn];
  }
  for (const v of itemsOf(project, 'valves')) {
    yield [v.id, 'isolationOverride.on', v.isolationOverride?.on];
  }
  for (const e of itemsOf(project, 'equipment')) {
    for (const kind of ['noDrain', 'noVent']) {
      for (const o of e.lototoOverrides?.[kind] ?? []) yield [e.id, `lototoOverrides.${kind}.on`, o.on];
    }
  }
  for (const doc of itemsOf(project, 'documents')) {
    yield [doc.id, 'approval.on', doc.approval?.on];
  }
}

// The schema only checks the YYYY-MM-DD shape; this rejects dates such as 2026-02-30.
function checkDates(project) {
  const issues = [];
  for (const [ref, field, value] of dateFields(project)) {
    if (value !== undefined && !isCalendarDate(value)) {
      issues.push(issue(ERROR, 'E_INVALID_DATE', [ref], { field, value }));
    }
  }
  return issues;
}

function checkStructure(project) {
  const issues = [];
  const index = indexIds(project, issues);
  checkTags(project, issues);
  checkDrawingRefs(project, index, issues);
  checkLines(project, index, issues);
  checkTerminals(project, issues);
  checkAttachments(project, index, issues);
  checkEnergySources(project, index, issues);
  checkValveOverrides(project, issues);
  checkLototoOverrides(project, index, issues);
  checkSides(project, index, issues);
  checkDocuments(project, index, issues);
  return issues;
}

// id -> { collection, kind, item }; kind is the node kind, 'line', or the collection name.
function indexIds(project, issues) {
  const index = new Map();
  for (const collection of ID_COLLECTIONS) {
    const kind = NODE_COLLECTIONS[collection] ?? (collection === 'lines' ? 'line' : collection);
    for (const item of itemsOf(project, collection)) {
      const existing = index.get(item.id);
      if (existing) {
        issues.push(issue(ERROR, 'E_DUPLICATE_ID', [item.id], {
          collections: [existing.collection, collection],
        }));
      } else {
        index.set(item.id, { collection, kind, item });
      }
    }
  }
  return index;
}

// Tags must be unambiguous in the field, so comparison ignores case and surrounding spaces.
// Line numbers are exempt: one line number usually spans several segments.
function checkTags(project, issues) {
  const seen = new Map();
  for (const collection of TAGGED_COLLECTIONS) {
    for (const item of itemsOf(project, collection)) {
      if (isBlank(item.tag)) continue;
      const key = item.tag.trim().toUpperCase();
      const first = seen.get(key);
      if (first) issues.push(issue(ERROR, 'E_DUPLICATE_TAG', [first, item.id], { tag: item.tag }));
      else seen.set(key, item.id);
    }
  }
}

function checkDrawingRefs(project, index, issues) {
  for (const collection of ID_COLLECTIONS) {
    for (const item of itemsOf(project, collection)) {
      if (item.drawing === undefined) continue;
      if (index.get(item.drawing)?.collection !== 'drawings') {
        issues.push(issue(ERROR, 'E_UNKNOWN_DRAWING', [item.id], { drawing: item.drawing }));
      }
    }
  }
}

function checkLines(project, index, issues) {
  for (const line of itemsOf(project, 'lines')) {
    for (const endpoint of ['from', 'to']) {
      const target = index.get(line[endpoint]);
      if (!target) {
        issues.push(issue(ERROR, 'E_LINE_ENDPOINT_UNKNOWN', [line.id], { endpoint, value: line[endpoint] }));
      } else if (!Object.hasOwn(NODE_COLLECTIONS, target.collection)) {
        issues.push(issue(ERROR, 'E_LINE_ENDPOINT_NOT_A_NODE', [line.id], {
          endpoint, value: line[endpoint], found: target.kind,
        }));
      }
    }
    if (line.from === line.to) issues.push(issue(ERROR, 'E_LINE_SELF_LOOP', [line.id]));
  }
}

// An open end whose connection is not known (from an import) is a structure error: a path could
// leave the drawing there unseen. The user chooses what it is, or completes the piping.
function checkTerminals(project, issues) {
  for (const terminal of itemsOf(project, 'terminals')) {
    if (terminal.kind === 'unknown') issues.push(issue(ERROR, 'E_TERMINAL_KIND_UNKNOWN', [terminal.id], { sourceType: terminal.sourceType ?? null }));
  }
}

// Attachments on a valve are refused: it would be unclear on which side they sit.
function checkAttachments(project, index, issues) {
  for (const collection of Object.keys(ATTACHMENT_COLLECTIONS)) {
    for (const item of itemsOf(project, collection)) {
      const target = index.get(item.attachedTo);
      if (!target || !ATTACHABLE_KINDS.has(target.kind)) {
        issues.push(issue(ERROR, 'E_ATTACHMENT_TARGET_INVALID', [item.id], {
          attachedTo: item.attachedTo, found: target?.kind ?? null,
        }));
      }
    }
  }
}

function checkEnergySources(project, index, issues) {
  for (const source of itemsOf(project, 'energySources')) {
    for (const fed of source.feeds) {
      const target = index.get(fed);
      const valid =
        target?.kind === 'equipment' ||
        (target?.kind === 'valve' && ACTUATED_VALVE_TYPES.includes(target.item.type));
      if (!valid) {
        issues.push(issue(ERROR, 'E_ENERGY_FEED_INVALID', [source.id], {
          feeds: fed, found: target?.kind ?? null,
        }));
      }
    }
  }
}

function checkValveOverrides(project, issues) {
  for (const valve of itemsOf(project, 'valves')) {
    if (!isOverrideAllowed(valve)) {
      issues.push(issue(ERROR, 'E_OVERRIDE_NOT_ALLOWED', [valve.id], { type: valve.type }));
    }
  }
}

// Only existence is checked here; whether the section lies inside the envelope of this
// equipment depends on the isolation result and is checked there.
function checkLototoOverrides(project, index, issues) {
  for (const equipment of itemsOf(project, 'equipment')) {
    for (const kind of ['noDrain', 'noVent']) {
      for (const override of equipment.lototoOverrides?.[kind] ?? []) {
        const target = index.get(override.section);
        const isLineOrNode = target && (target.kind === 'line' || Object.hasOwn(NODE_COLLECTIONS, target.collection));
        if (!isLineOrNode) {
          issues.push(issue(ERROR, 'E_OVERRIDE_SECTION_UNKNOWN', [equipment.id], {
            override: kind, section: override.section,
          }));
        }
      }
    }
  }
}

// Equipment with sides needs every reference to it to name a side (CLAUDE.md decision 5);
// anything else must not name one. Unknown referenced ids are reported by the other checks.
function checkSides(project, index, issues) {
  for (const equipment of itemsOf(project, 'equipment')) {
    const seen = new Set();
    for (const side of equipment.sides ?? []) {
      if (seen.has(side.id)) issues.push(issue(ERROR, 'E_SIDE_DUPLICATE', [equipment.id], { side: side.id }));
      seen.add(side.id);
    }
  }
  const check = (ref, field, nodeId, side) => {
    const target = index.get(nodeId);
    if (!target) return;
    const sides = target.kind === 'equipment' ? target.item.sides : undefined;
    const params = { field, node: nodeId, side: side ?? null };
    if (!sides) {
      if (side !== undefined) issues.push(issue(ERROR, 'E_SIDE_NOT_APPLICABLE', [ref], params));
    } else if (side === undefined) {
      issues.push(issue(ERROR, 'E_SIDE_REQUIRED', [ref], params));
    } else if (!sides.some((s) => s.id === side)) {
      issues.push(issue(ERROR, 'E_SIDE_UNKNOWN', [ref], params));
    }
  };
  for (const line of itemsOf(project, 'lines')) {
    check(line.id, 'fromSide', line.from, line.fromSide);
    check(line.id, 'toSide', line.to, line.toSide);
  }
  for (const collection of Object.keys(ATTACHMENT_COLLECTIONS)) {
    for (const item of itemsOf(project, collection)) check(item.id, 'side', item.attachedTo, item.side);
  }
  for (const equipment of itemsOf(project, 'equipment')) {
    for (const kind of ['noDrain', 'noVent']) {
      for (const override of equipment.lototoOverrides?.[kind] ?? []) {
        check(equipment.id, `lototoOverrides.${kind}.side`, override.section, override.side);
      }
    }
  }
}

// A stale document must not block every LOTOTO, so this is a warning.
function checkDocuments(project, index, issues) {
  for (const doc of itemsOf(project, 'documents')) {
    if (index.get(doc.target)?.kind !== 'equipment') {
      issues.push(issue(WARNING, 'W_DOCUMENT_TARGET_UNKNOWN', [doc.id], { target: doc.target }));
    }
  }
}

function isBlank(value) {
  return typeof value !== 'string' || value.trim() === '';
}

function isCalendarDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
