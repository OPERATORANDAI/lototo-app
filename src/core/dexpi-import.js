// DEXPI import (CLAUDE.md step 7): a DEXPI file becomes a new drawing in the project with its
// equipment, valves, blinds, tees, terminals, lines and instruments. Pure apart from the file hash.
//
// Whatever affects safety is put into the project data itself, so the ordinary checks report it
// and the report goes away once the user puts it right:
//   - an open line end, or an end at something that is not a piping item, becomes a terminal of
//     kind 'unknown' (structure error until the user chooses what is connected);
//   - a valve type is derived (typeFromDexpi: confirmed on site on every LOTOTO); a class outside
//     the specification becomes type 'unknown' (error in every LOTOTO that reaches it);
//   - a line to equipment with chambers whose nozzle has no chamber gets no side (structure error);
//   - an item without a plant tag gets an automatic number (error as isolation point).
// In-line fittings (reducer, flange, strainer, ...) that let the flow through become part of their
// line. A drain or vent stays what DEXPI draws (tee, valve, blind flange): the user turns it into
// a drain or vent (decision 2), it is never guessed. The notes of the reader are kept in the
// drawing as the import report: what was found at the time of import, they never block anything.
import { DexpiError, readDexpi, summarizeDexpi } from './dexpi.js';
import { deriveValve } from './dexpi-classes.js';
import { bytesToBase64, suggestDrawingNumber } from './drawing-file.js';
import { newItemId } from './edit.js';
import { sha256HexBytes } from './hash.js';
import { INFO, issue, sortIssues } from './issues.js';
import { ATTACHMENT_COLLECTIONS, NODE_COLLECTIONS, itemsOf } from './model.js';
import { compareStrings } from './order.js';

const COLLECTIONS = [...Object.keys(NODE_COLLECTIONS), 'lines', ...Object.keys(ATTACHMENT_COLLECTIONS)];
const VALVE_KINDS = new Set(['valve', 'check', 'safety', 'unknown']);
// Items in a segment that separate it into parts that may be different sections.
const SEGMENT_SPLITTERS = new Set([...VALVE_KINDS, 'blind']);
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

// File -> import plan { project, drawingId, summary }; the project is the given one with the new
// drawing and its items added. Throws DexpiError: the reasons of readDexpi, and
//   duplicateId     the file uses an id twice: references are ambiguous (params.ids)
//   drawingExists   the project already has a drawing with this number (params.number)
export async function prepareDexpiImport(project, fileName, bytes) {
  const plant = readDexpi(bytes);
  const duplicates = plant.notes.filter((n) => n.code === 'E_DEXPI_DUPLICATE_ID').map((n) => n.refs[0]);
  if (duplicates.length > 0) throw new DexpiError('duplicateId', { ids: [...new Set(duplicates)].sort(compareStrings) });
  const file = {
    name: fileName, mediaType: 'application/xml', size: bytes.length, sha256: await sha256HexBytes(bytes), data: bytesToBase64(bytes),
  };
  return planDexpiImport(project, plant, file);
}

export function planDexpiImport(project, plant, file) {
  return new Importer(project, plant, file).run();
}

class Importer {
  constructor(project, plant, file) {
    this.plant = plant;
    this.file = file;
    this.next = structuredClone(project);
    for (const collection of ['drawings', ...COLLECTIONS]) this.next[collection] = itemsOf(this.next, collection);
    this.idOf = new Map(); // DEXPI ref -> project id
    this.sideOf = new Map(); // chamber ref -> side id of its equipment
    this.notes = [];
    this.added = Object.fromEntries(COLLECTIONS.map((c) => [c, 0]));
  }

  run() {
    const drawing = this.addDrawing();
    this.drawingId = drawing.id;
    const connected = new Set(this.plant.links.flatMap((l) => [l.from?.ref, l.to?.ref]).filter(Boolean));
    for (const equipment of this.plant.equipment) {
      if (equipment.kind === 'equipment' || connected.has(equipment.ref)) this.addEquipment(equipment);
    }
    const degree = this.degrees();
    const fittings = new Map();
    for (const item of this.plant.items) {
      if (item.kind === 'fitting' && degree.get(item.ref) === 2) fittings.set(item.ref, item);
      else this.addItem(item, degree.get(item.ref) ?? 0);
    }
    this.addLines(fittings);
    this.addInstruments(fittings);
    if (fittings.size > 0) {
      const names = [...new Set([...fittings.values()].map((f) => f.dexpiClass))].sort(compareStrings);
      this.notes.push(issue(INFO, 'I_DEXPI_FITTINGS_IN_LINE', [], { count: fittings.size, names }));
    }
    drawing.dexpi.notes = sortIssues([...this.plant.notes, ...this.notes].map((n) => ({ ...n, refs: n.refs.map((r) => this.idOf.get(r) ?? r) })));
    return { project: this.next, drawingId: drawing.id, summary: this.summary(drawing) };
  }

  add(collection, item) {
    const withoutBlanks = Object.fromEntries(Object.entries(item).filter(([, v]) => v !== null && v !== undefined && v !== ''));
    withoutBlanks.id = newItemId(this.next, collection, withoutBlanks);
    this.next[collection].push(withoutBlanks);
    this.added[collection] += 1;
    return withoutBlanks.id;
  }

  addDrawing() {
    const { drawing, origin } = this.plant;
    const key = (s) => String(s ?? '').trim().toUpperCase();
    const fromFileName = !drawing.number;
    const number = drawing.number ?? suggestDrawingNumber(this.file.name) ?? 'PID';
    const existing = this.next.drawings.find((d) => key(d.number) === key(number));
    if (existing) throw new DexpiError('drawingExists', { number });
    const item = {
      id: newItemId(this.next, 'drawings', { number }),
      number,
      ...(drawing.title || drawing.name ? { title: drawing.title ?? drawing.name } : {}),
      ...(drawing.revision ? { revision: drawing.revision } : {}),
      source: 'dexpi',
      ...(fromFileName ? { numberFromFileName: true } : {}),
      dexpi: {
        file: this.file,
        format: this.plant.format,
        ...optional({
          application: this.plant.application,
          applicationVersion: this.plant.applicationVersion,
          schemaVersion: this.plant.schemaVersion,
          originatingSystem: origin.system,
        }),
        notes: [],
      },
    };
    this.next.drawings.push(item);
    return item;
  }

  addEquipment(equipment) {
    const used = new Set();
    const sides = equipment.chambers.length >= 2
      ? equipment.chambers.map((chamber, i) => {
        let id = slug(chamber.name) ?? `chamber-${i + 1}`;
        if (used.has(id)) id = `${id}-${i + 1}`;
        used.add(id);
        this.sideOf.set(chamber.ref, id);
        return chamber.name ? { id, description: chamber.name } : { id };
      })
      : undefined;
    const id = this.add('equipment', {
      tag: equipment.tag, type: equipment.type ?? 'other', sourceType: equipment.dexpiClass, description: equipment.description,
      drawing: this.drawingId, sides,
    });
    this.idOf.set(equipment.ref, id);
  }

  // Number of links at each piping item.
  degrees() {
    const degree = new Map();
    for (const link of this.plant.links) {
      for (const end of [link.from, link.to]) if (end) degree.set(end.ref, (degree.get(end.ref) ?? 0) + 1);
    }
    return degree;
  }

  addItem(item, degree) {
    const common = { tag: item.tag, drawing: this.drawingId };
    let collection;
    let fields;
    if (VALVE_KINDS.has(item.kind)) {
      collection = 'valves';
      const derived = deriveValve(item);
      fields = {
        ...derived, sourceType: item.dexpiClass, sourceNumber: item.number, description: item.description,
        ...(derived.type === 'unknown' ? {} : { typeFromDexpi: true }),
      };
    } else if (item.kind === 'blind') {
      collection = 'blinds';
      fields = { type: item.blindType, sourceType: item.dexpiClass, sourceNumber: item.number, description: item.description };
    } else if (item.kind === 'junction' || (item.kind === 'fitting' && degree > 2)) {
      collection = 'junctions';
      fields = {};
    } else if (item.kind === 'terminal') {
      collection = 'terminals';
      fields = { kind: 'off-page', sourceType: item.dexpiClass };
    } else if (item.kind === 'unknownConnection') {
      // DEXPI 2.0: one end of a connection of a class outside the specification (e.g. a hose
      // coupling, which may be open or detached): what is connected there is not known.
      collection = 'terminals';
      fields = { kind: 'unknown', sourceType: item.dexpiClass };
    } else if (item.kind === 'fitting' && degree === 1) {
      // A fitting at a line end (a plug, a funnel, ...): what is connected there is not known.
      collection = 'terminals';
      fields = { kind: 'unknown', sourceType: item.dexpiClass };
    } else {
      // A fitting that no line reaches is not part of the P&ID: listed, not imported.
      this.notes.push(issue(INFO, 'I_DEXPI_ITEM_NOT_CONNECTED', [item.ref], { dexpiClass: item.dexpiClass }));
      return;
    }
    this.idOf.set(item.ref, this.add(collection, { ...common, ...fields }));
  }

  // One line per run of links between two nodes; fittings that let the flow through are taken
  // into the line. An open end becomes a terminal of kind unknown.
  addLines(fittings) {
    const links = this.plant.links;
    const byItem = new Map();
    links.forEach((link, i) => {
      for (const end of [link.from, link.to]) if (end && fittings.has(end.ref)) byItem.set(end.ref, [...(byItem.get(end.ref) ?? []), i]);
    });
    const done = new Set();
    this.lineOfSegment = new Map();
    this.lineOfFitting = new Map();
    links.forEach((link, start) => {
      if (done.has(start)) return;
      // A run of only fittings without a node at either end would be a loop of pipe, and a piece of
      // pipe connected to nothing at all cannot be part of any path: not a line (both are in the
      // report of the reader).
      const ends = [link.from, link.to];
      if (ends.every((end) => end && fittings.has(end.ref))) return;
      if (ends.every((end) => end === null)) return;
      const outward = ends.findIndex((end) => end && fittings.has(end.ref));
      const run = [start];
      done.add(start);
      const passed = [];
      let far = outward === -1 ? null : ends[outward];
      const near = outward === -1 ? ends : [ends[1 - outward]];
      while (far && fittings.has(far.ref)) {
        passed.push(far.ref);
        const nextLink = (byItem.get(far.ref) ?? []).find((i) => !done.has(i));
        if (nextLink === undefined) break;
        done.add(nextLink);
        run.push(nextLink);
        const other = links[nextLink].from?.ref === far.ref ? links[nextLink].to : links[nextLink].from;
        far = other;
      }
      const [a, b] = outward === -1 ? near : [near[0], far];
      this.addLine(run.map((i) => links[i]), a, b, passed);
    });
    for (const [ref] of fittings) {
      if (!this.lineOfFitting.has(ref)) this.notes.push(issue(INFO, 'I_DEXPI_ITEM_NOT_CONNECTED', [ref], { dexpiClass: fittings.get(ref).dexpiClass }));
    }
  }

  addLine(run, a, b, passed) {
    const joined = (key) => [...new Set(run.map((l) => l[key]).filter(Boolean))].join(' / ') || null;
    const from = this.endpoint(a);
    const to = this.endpoint(b);
    const id = this.add('lines', {
      tag: joined('lineNumber'), from: from.id, to: to.id, fromSide: from.side, toSide: to.side,
      medium: joined('fluidCode'), nominalSize: joined('nominalSize'), drawing: this.drawingId,
    });
    // An instrument on a segment goes on its first line; one on a piece of pipe (DEXPI 2.0: a
    // connection) on exactly the line of that pipe.
    for (const link of run) {
      if (!this.lineOfSegment.has(link.segment)) this.lineOfSegment.set(link.segment, id);
      if (link.connection) this.lineOfSegment.set(link.connection, id);
    }
    for (const ref of passed) this.lineOfFitting.set(ref, id);
  }

  // Node id (and side) of a link end; an open end, or one at something that was not imported,
  // becomes a terminal of kind unknown.
  endpoint(end) {
    const id = end ? this.idOf.get(end.ref) : undefined;
    if (id === undefined) return { id: this.add('terminals', { kind: 'unknown', drawing: this.drawingId }) };
    return { id, side: end.chamber ? this.sideOf.get(end.chamber) : undefined };
  }

  addInstruments(fittings) {
    for (const instrument of this.plant.instruments) {
      const where = this.attachment(instrument.location, fittings);
      if (!where) {
        this.notes.push(issue(INFO, 'I_DEXPI_INSTRUMENT_NOT_PLACED', [instrument.ref], { tag: instrument.tag }));
        continue;
      }
      this.idOf.set(instrument.ref, this.add('instruments', {
        tag: instrument.tag, type: instrument.type, ...where, alarms: [], interlocks: [], drawing: this.drawingId,
      }));
    }
  }

  // Equipment, a tee or a line; on a valve, blind or terminal an instrument goes on its line
  // (validation refuses attachments on valves: it would be unclear on which side they sit). That
  // move is never silent: placedFromDexpi makes every LOTOTO ask to check the side on site, since
  // a pressure gauge on the wrong side of a valve can read 0 bar while the other section is still
  // under pressure (CLAUDE.md step 7b).
  attachment(location, fittings) {
    // On a piece of pipe (DEXPI 2.0): exactly its line.
    if (location.kind === 'pipe') {
      const line = this.lineOfSegment.get(location.ref);
      return line ? { attachedTo: line } : null;
    }
    // On a segment: its first line. With a valve or blind in that segment, the instrument may sit
    // on either side of it: marked, so every LOTOTO asks to check the side on site (decision of
    // the user 2026-11-30), as for an instrument on a valve.
    if (location.kind === 'segment') {
      const line = this.lineOfSegment.get(location.ref);
      if (!line) return null;
      const items = this.plant.segments?.find((s) => s.ref === location.ref)?.items ?? [];
      const splitter = items.find((ref) => SEGMENT_SPLITTERS.has(this.plant.items.find((i) => i.ref === ref)?.kind) && this.idOf.has(ref));
      return splitter
        ? { attachedTo: line, placedFromDexpi: { from: this.idOf.get(splitter), sourceType: 'PipingNetworkSegment' } }
        : { attachedTo: line };
    }
    if (fittings.has(location.ref)) {
      const line = this.lineOfFitting.get(location.ref);
      return line ? { attachedTo: line } : null;
    }
    const id = this.idOf.get(location.ref);
    if (id === undefined) return null;
    const node = this.next.equipment.find((e) => e.id === id) ? 'equipment' : this.next.junctions.find((j) => j.id === id) ? 'junction' : 'other';
    if (node === 'equipment') return location.chamber && this.sideOf.has(location.chamber) ? { attachedTo: id, side: this.sideOf.get(location.chamber) } : { attachedTo: id };
    if (node === 'junction') return { attachedTo: id };
    const line = this.next.lines.filter((l) => l.drawing === this.drawingId && (l.from === id || l.to === id)).map((l) => l.id).sort(compareStrings)[0];
    if (!line) return null;
    const sourceType = this.plant.items.find((i) => i.ref === location.ref)?.dexpiClass;
    return { attachedTo: line, placedFromDexpi: { from: id, ...(sourceType ? { sourceType } : {}) } };
  }

  summary(drawing) {
    const notes = drawing.dexpi.notes;
    const count = (severity) => notes.filter((n) => n.severity === severity).length;
    const ofDrawing = (collection) => this.next[collection].filter((i) => i.drawing === drawing.id);
    return {
      drawing: { id: drawing.id, number: drawing.number, title: drawing.title ?? null, revision: drawing.revision ?? null, numberFromFileName: drawing.numberFromFileName === true },
      origin: this.plant.origin.system,
      version: this.plant.applicationVersion ?? this.plant.schemaVersion,
      added: this.added,
      recognised: summarizeDexpi(this.plant).recognised,
      openEnds: ofDrawing('terminals').filter((t) => t.kind === 'unknown').length,
      untaggedValves: ofDrawing('valves').filter((v) => !v.tag).length,
      derivedValves: ofDrawing('valves').filter((v) => v.typeFromDexpi).length,
      notes: { error: count('error'), warning: count('warning'), info: count('info') },
    };
  }
}

function optional(fields) {
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => typeof v === 'string' && v.trim() !== ''));
}

// "Chamber 1" -> "Chamber-1"; null when nothing usable is left.
function slug(name) {
  const id = String(name ?? '').trim().replace(/[^A-Za-z0-9_.-]+/g, '-').replace(/^[^A-Za-z0-9]+/, '').replace(/-+$/, '');
  return ID_PATTERN.test(id) ? id : null;
}
