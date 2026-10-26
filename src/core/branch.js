// "Omzetten naar aftap/vent" (CLAUDE.md step 7, decision 2). DEXPI has no drain or vent class: a
// drain is drawn as a branch, tee (or equipment nozzle) -> hand valve -> blind flange or open end.
// The import takes that over literally; only the user turns it into a drain or vent, never the
// app by itself. Pure: a new project is returned, the given one is not changed.
//
// The branch is removed (valve, its lines, the blind flange or open end) and a drain or vent is
// attached to the tee or equipment it branched from. What else hangs on the branch (an
// instrument, another drain) is never moved silently: the conversion is refused with the list.
import { EditError, findItem, newItemId, referencesTo } from './edit.js';
import { itemsOf } from './model.js';
import { compareStrings } from './order.js';
import { canIsolate } from './valve-rules.js';

const HOSTS = new Set(['equipment', 'junctions']);
// Why a valve is not a branch that can be converted: one issue code per reason.
export const BRANCH_PROBLEMS = Object.freeze({
  notAValve: 'E_BRANCH_NOT_A_VALVE',
  notIsolating: 'E_BRANCH_NOT_ISOLATING',
  noHost: 'E_BRANCH_NO_HOST',
  endNotOpen: 'E_BRANCH_END_NOT_OPEN',
  inUse: 'E_BRANCH_IN_USE',
});
const OPEN_END_KINDS = new Set(['unknown', 'atmosphere']);

// The branch at a valve, or { problem } saying why it is not one:
//   notAValve, notIsolating   the valve is not a valve that closes (a drain valve is a hand valve)
//   noHost                    one side of the valve does not go to a tee or equipment
//   endNotOpen                beyond the valve is something else than a blind flange or open end
//   inUse                     something else refers to the branch (refs: { collection, id })
export function branchAt(project, valveId) {
  const found = findItem(project, valveId);
  if (found?.collection !== 'valves') return { problem: 'notAValve' };
  const valve = found.item;
  if (!safeCanIsolate(valve)) return { problem: 'notIsolating' };
  const lines = itemsOf(project, 'lines').filter((l) => l.from === valveId || l.to === valveId);
  const other = (line, id) => (line.from === id ? { node: line.to, side: line.toSide } : { node: line.from, side: line.fromSide });
  const sides = lines.map((line) => ({ line, ...other(line, valveId) }));
  const hostSide = sides.find((s) => HOSTS.has(findItem(project, s.node)?.collection));
  if (!hostSide || lines.length > 2) return { problem: 'noHost' };
  const outer = sides.filter((s) => s !== hostSide);
  let end = null;
  if (outer.length === 1) {
    end = findItem(project, outer[0].node);
    const isOpen = end && end.collection === 'terminals' && OPEN_END_KINDS.has(end.item.kind);
    const isBlindFlange = end && end.collection === 'blinds' && end.item.type === 'blind-flange';
    const endLines = itemsOf(project, 'lines').filter((l) => l.from === outer[0].node || l.to === outer[0].node);
    if (!(isOpen || isBlindFlange) || endLines.length !== 1) return { problem: 'endNotOpen' };
  }
  const removed = [valveId, ...lines.map((l) => l.id), ...(end ? [end.item.id] : [])];
  const inside = new Set(removed);
  const refs = removed.flatMap((id) => referencesTo(project, id)).filter((r) => !inside.has(r.id));
  if (refs.length > 0) {
    const unique = [...new Map(refs.map((r) => [r.id, { collection: r.collection, id: r.id }])).values()];
    return { problem: 'inUse', refs: unique.sort((a, b) => compareStrings(a.id, b.id)) };
  }
  const host = findItem(project, hostSide.node);
  return {
    valve: valveId,
    host: host.item.id,
    hostCollection: host.collection,
    side: host.collection === 'equipment' && host.item.sides ? hostSide.side : undefined,
    removed,
    end: end ? { collection: end.collection, id: end.item.id } : null,
  };
}

// kind: 'drains' or 'vents'; tag and destination as chosen by the user.
export function convertBranch(project, valveId, { kind, tag, destination, description }) {
  if (kind !== 'drains' && kind !== 'vents') throw new EditError('E_EDIT_COLLECTION', { collection: kind });
  const branch = branchAt(project, valveId);
  if (branch.problem) throw new EditError(BRANCH_PROBLEMS[branch.problem], { id: valveId, ...(branch.refs ? { refs: branch.refs } : {}) });
  if (String(tag ?? '').trim() === '') throw new EditError('E_BRANCH_TAG_REQUIRED', { id: valveId });
  const valve = findItem(project, valveId).item;
  const removed = new Set(branch.removed);
  const next = structuredClone(project);
  for (const collection of ['valves', 'lines', 'blinds', 'terminals']) {
    if (Array.isArray(next[collection])) next[collection] = next[collection].filter((i) => !removed.has(i.id));
  }
  const point = {
    tag: tag.trim(),
    attachedTo: branch.host,
    ...(branch.side ? { side: branch.side } : {}),
    destination,
    ...(description ? { description } : {}),
    drawing: valve.drawing,
  };
  point.id = newItemId(next, kind, point);
  next[kind] = [...itemsOf(next, kind), point];
  return { project: next, id: point.id, removed: branch.removed };
}

function safeCanIsolate(valve) {
  try {
    return canIsolate(valve);
  } catch {
    return false;
  }
}
