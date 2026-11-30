// DEXPI 1.x (Proteus XML, root <PlantModel>) -> the DEXPI plant: a reader-neutral picture of the
// P&ID that the import maps onto a project (CLAUDE.md step 7). Pure: a parsed XML tree in, data
// out. Nothing is left out silently: what is not recognised is listed in `notes` (issues with
// DEXPI ids as refs).
//
// Piping topology in Proteus: a PipingNetworkSegment holds its items (piping components, off-page
// connectors, ...) in flow order between centre lines, and one <Connection FromID ToID> that names
// the item at each end of the segment; that end item may be outside the segment (a nozzle, an item
// of another segment) or the segment's own first or last item. A missing FromID or ToID is an
// open end. Port numbers (FromNode/ToNode) are not used: the graph is undirected and a tee is one
// node.
//
// The plant:
//   format, application, applicationVersion, schemaVersion, origin { system, vendor, version, date }
//   drawing    { number, name, title, revision }  (null when absent)
//   equipment  [{ ref, dexpiClass, kind: 'equipment' | 'drive', type, tag, description, chambers }]
//   items      [{ ref, element, dexpiClass, kind, body?, blindType?, tag, number, description,
//              actuator }]  tag: a plant tag (PositionNumber, TagName, or the number of the
//              actuating system); number: PipingComponentNumber, a sequence number within the
//              line (C1, C2, ...), not a plant tag
//   links      [{ segment, lineNumber, fluidCode, nominalSize, from, to }]  end: { ref, nozzle?,
//              chamber? } or null (open end)
//   segments   [{ ref, items }]  the piping items inside each segment, in flow order (an
//              instrument whose measuring point is only a segment with a valve or blind in it
//              is placed on a line next to that valve: on which side is checked on site)
//   instruments [{ ref, tag, type, location: { ref, kind } }]
//   notes      issues
import { ERROR, INFO, WARNING, issue, sortIssues } from './issues.js';
import {
  CHAMBER_CLASS, SPECIFIED_EQUIPMENT_CLASSES, classifyEquipment, classifyPipingItem, isDrivenPart,
} from './dexpi-classes.js';
import { descendants, firstChild } from './xml.js';

// Elements inside a segment that are drawing only, or data read elsewhere.
const SEGMENT_SKIP = new Set([
  'CenterLine', 'PipeFlowArrow', 'PipeSlopeSymbol', 'InsulationSymbol', 'Label', 'Text', 'NominalDiameter',
  'GenericAttributes', 'Association', 'Extent', 'Presentation', 'PersistentID', 'Description', 'Position',
  'Scale', 'Connection', 'Line', 'PolyLine', 'Circle', 'Shape', 'TrimmedCurve',
]);
const SEGMENT_ITEMS = new Set(['PipingComponent', 'PipeOffPageConnector', 'PipeConnectorSymbol', 'PropertyBreak', 'Equipment']);
const TERMINAL_ELEMENTS = new Set(['PipeOffPageConnector', 'PipeConnectorSymbol']);
// A part inside a valve that means it has an actuator.
const ACTUATOR_PARTS = new Set(['Actuator', 'ControlledActuator', 'Positioner', 'Diaphragm']);
// Top-level elements and what they are when not imported (one info per kind, with a count).
const NOT_IMPORTED = Object.freeze({
  Drawing: 'graphics', ShapeCatalogue: 'graphics', Label: 'graphics', Text: 'graphics', Extent: 'graphics',
  PolyLine: 'graphics', Line: 'graphics', Circle: 'graphics', Shape: 'graphics', TrimmedCurve: 'graphics',
  PlantStructureItem: 'plantStructure', InstrumentationLoopFunction: 'loops', InstrumentLoop: 'loops',
  InformationFlow: 'signalLines', SignalLine: 'signalLines', ProcessSignalGeneratingSystem: 'measuringSystems',
});
const READ_TOP_LEVEL = new Set([
  'PlantInformation', 'MetaData', 'Equipment', 'PipingNetworkSystem', 'ActuatingSystem',
  'ProcessInstrumentationFunction', 'Nozzle', 'UnitsOfMeasure', 'PersistentID', 'Presentation',
]);
const SYSTEM_SKIP = new Set(['GenericAttributes', 'Label', 'Association', 'PersistentID', 'Description', 'Extent', 'Presentation']);

export function readProteus(root) {
  return new ProteusReader(root).read();
}

class ProteusReader {
  constructor(root) {
    this.root = root;
    this.notes = [];
    this.notImported = new Map();
    this.byId = new Map();
    this.parentOf = new Map();
    this.locatedIn = new Map(); // id -> ids of the elements that are "the location of" it
  }

  read() {
    this.index();
    const info = firstChild(this.root, 'PlantInformation')?.attributes ?? {};
    this.readActuators();
    const equipment = this.readEquipment();
    const { items, links, segments } = this.readPiping();
    const instruments = this.readInstruments();
    for (const node of this.root.children) {
      if (NOT_IMPORTED[node.name]) this.countNotImported(NOT_IMPORTED[node.name]);
      else if (!READ_TOP_LEVEL.has(node.name)) this.countNotImported('unknownElements', node.name);
    }
    for (const [kind, { count, names }] of this.notImported) {
      if (names.size === 0) this.notes.push(issue(INFO, 'I_DEXPI_NOT_IMPORTED', [], { kind, count }));
      else this.notes.push(issue(INFO, 'I_DEXPI_NOT_IMPORTED_NAMED', [], { kind, count, names: [...names].sort() }));
    }
    return {
      format: 'proteus',
      application: info.Application ?? null,
      applicationVersion: info.ApplicationVersion ?? null,
      schemaVersion: info.SchemaVersion ?? null,
      origin: {
        system: info.OriginatingSystem ?? null,
        vendor: info.OriginatingSystemVendor ?? null,
        version: info.OriginatingSystemVersion ?? null,
        date: info.Date ?? null,
      },
      drawing: this.readDrawing(),
      equipment,
      items,
      links,
      segments,
      instruments,
      notes: sortIssues(this.notes),
    };
  }

  // Every element with an ID, outside the shape catalogue (symbol templates, not plant items).
  index() {
    const visit = (node) => {
      for (const child of node.children) {
        if (child.name === 'ShapeCatalogue') continue;
        this.parentOf.set(child, node);
        const id = child.attributes.ID;
        for (const target of associations(child, 'is the location of')) {
          if (id !== undefined) this.locatedIn.set(target, [...(this.locatedIn.get(target) ?? []), id]);
        }
        if (id !== undefined) {
          if (this.byId.has(id)) this.notes.push(issue(ERROR, 'E_DEXPI_DUPLICATE_ID', [id], { line: child.line }));
          else this.byId.set(id, child);
        }
        visit(child);
      }
    };
    visit(this.root);
  }

  countNotImported(kind, name) {
    const entry = this.notImported.get(kind) ?? { count: 0, names: new Set() };
    entry.count++;
    if (name) entry.names.add(name);
    this.notImported.set(kind, entry);
  }

  readDrawing() {
    const meta = attributesOf(firstChild(this.root, 'MetaData'));
    const drawing = firstChild(this.root, 'Drawing')?.attributes ?? {};
    return {
      number: meta.DrawingNumber ?? null,
      name: meta.DrawingName ?? drawing.Name ?? null,
      title: meta.DrawingSubTitle ?? drawing.Title ?? null,
      revision: meta.RevisionNumber ?? null,
    };
  }

  // Valve id -> { tag, failAction } from the actuating systems; plus valves that show an
  // actuator in another way. Conservative: any sign of an actuator makes a valve actuated.
  readActuators() {
    this.actuators = new Map();
    for (const system of this.root.children.filter((n) => n.name === 'ActuatingSystem')) {
      const tag = attributesOf(system).ActuatingSystemNumber ?? system.attributes.TagName ?? null;
      let failAction = null;
      const valves = [];
      for (const part of descendants(system)) {
        if (part.attributes.ComponentClass === 'ControlledActuator') {
          failAction = attributesOf(part).FailActionSpecialization ?? failAction;
        }
        for (const association of part.children.filter((c) => c.name === 'Association' && c.attributes.Type === 'refers to')) {
          valves.push(association.attributes.ItemID);
        }
      }
      for (const valve of valves) this.actuators.set(valve, { tag, failAction: failAction || null, source: 'actuatingSystem' });
    }
    // Actuating functions located in a valve or in a segment.
    this.actuatedSegments = new Set();
    for (const node of descendants(this.root)) {
      if (node.name !== 'ActuatingFunction') continue;
      for (const location of associations(node, 'is located in')) {
        const target = this.byId.get(location);
        if (target?.name === 'PipingNetworkSegment') this.actuatedSegments.add(location);
        else if (target && !this.actuators.has(location)) this.actuators.set(location, { tag: null, failAction: null, source: 'actuatingFunction' });
      }
    }
  }

  actuatorOf(node, segment) {
    const id = node.attributes.ID;
    if (this.actuators.has(id)) return this.actuators.get(id);
    if (associations(node, 'is referenced by').length > 0) return { tag: null, failAction: null, source: 'reference' };
    if (node.children.some((c) => ACTUATOR_PARTS.has(c.attributes.ComponentClass))) return { tag: null, failAction: null, source: 'part' };
    if (segment && this.actuatedSegments.has(segment.attributes.ID)) return { tag: null, failAction: null, source: 'segment' };
    return null;
  }

  readEquipment() {
    this.nozzles = new Map(); // nozzle id -> { equipment, chamber, tag }
    this.equipmentById = new Map();
    const result = [];
    const owners = [
      ...this.root.children.filter((n) => n.name === 'Equipment'),
      ...[...descendants(this.root)].filter((n) => n.name === 'Equipment' && this.parentOf.get(n)?.name === 'PipingNetworkSegment'),
    ];
    for (const node of owners) {
      const equipment = this.equipmentItem(node);
      if (equipment) result.push(equipment);
    }
    for (const node of this.root.children.filter((n) => n.name === 'Nozzle')) {
      this.notes.push(issue(ERROR, 'E_DEXPI_NOZZLE_WITHOUT_EQUIPMENT', [node.attributes.ID ?? '?'], { line: node.line }));
    }
    return result;
  }

  equipmentItem(node) {
    const ref = node.attributes.ID;
    if (ref === undefined) {
      this.countNotImported('withoutId', node.name);
      return null;
    }
    const dexpiClass = node.attributes.ComponentClass ?? 'Equipment';
    const { kind, type } = classifyEquipment(dexpiClass);
    const attributes = attributesOf(node);
    const equipment = {
      ref, dexpiClass, kind, type: type ?? null,
      tag: equipmentTag(node, attributes),
      description: attributes.EquipmentDescription ?? null,
      chambers: [],
      line: node.line,
    };
    if (kind === 'drive') {
      this.notes.push(issue(WARNING, 'W_DEXPI_DRIVE', [ref], { dexpiClass, tag: equipment.tag }));
    } else if (type === null) {
      const code = SPECIFIED_EQUIPMENT_CLASSES.has(dexpiClass) ? 'W_DEXPI_EQUIPMENT_TYPE_OTHER' : 'W_DEXPI_EQUIPMENT_CLASS_UNKNOWN';
      this.notes.push(issue(WARNING, code, [ref], { dexpiClass, tag: equipment.tag }));
    }
    const nozzles = [];
    const visit = (parent, chamber) => {
      for (const child of parent.children) {
        if (child.name === 'Nozzle') nozzles.push({ node: child, chamber });
        else if (child.name === 'Equipment' || child.name === 'Component') {
          const partClass = child.attributes.ComponentClass ?? child.name;
          if (partClass === CHAMBER_CLASS && child.attributes.ID !== undefined) {
            equipment.chambers.push({ ref: child.attributes.ID, name: attributesOf(child).SubTagName ?? child.attributes.TagName ?? null });
            visit(child, child.attributes.ID);
          } else {
            if (isDrivenPart(partClass)) {
              this.notes.push(issue(WARNING, 'W_DEXPI_DRIVEN_PART', [ref, child.attributes.ID ?? ref], { dexpiClass: partClass, tag: equipment.tag }));
            } else this.countNotImported('equipmentParts', partClass);
            visit(child, chamber);
          }
        }
      }
    };
    visit(node, null);
    const chamberIds = new Set(equipment.chambers.map((c) => c.ref));
    for (const { node: nozzle, chamber } of nozzles) {
      const id = nozzle.attributes.ID;
      if (id === undefined) continue;
      const located = associations(nozzle, 'is located in').find((target) => chamberIds.has(target)) ?? null;
      const fromChamber = (this.locatedIn.get(id) ?? []).find((target) => chamberIds.has(target)) ?? null;
      this.nozzles.set(id, { equipment: ref, chamber: chamber ?? located ?? fromChamber, tag: attributesOf(nozzle).SubTagName ?? nozzle.attributes.TagName ?? null });
    }
    this.equipmentById.set(ref, equipment);
    return equipment;
  }

  readPiping() {
    const items = [];
    const links = [];
    const segments = [];
    const itemIds = new Set();
    for (const system of this.root.children.filter((n) => n.name === 'PipingNetworkSystem')) {
      const systemAttributes = attributesOf(system);
      for (const child of system.children) {
        if (child.name === 'PropertyBreak' && child.attributes.ID !== undefined) {
          items.push(this.pipingItem(child, null));
          itemIds.add(child.attributes.ID);
        } else if (child.name !== 'PipingNetworkSegment' && !SYSTEM_SKIP.has(child.name)) {
          this.countNotImported('unknownElements', child.name);
        }
      }
      for (const segment of system.children.filter((n) => n.name === 'PipingNetworkSegment')) {
        const segmentAttributes = attributesOf(segment);
        const chain = [];
        for (const child of segment.children) {
          if (SEGMENT_SKIP.has(child.name)) continue;
          if (!SEGMENT_ITEMS.has(child.name) && child.attributes.ID === undefined) {
            this.countNotImported('unknownElements', child.name);
            continue;
          }
          // An item without id has its place in the flow order all the same: it gets a reference
          // of its own ("#line-<n>", never a valid XML id), so it is not left out.
          let ref = child.attributes.ID;
          if (ref === undefined) {
            ref = `#line-${child.line}`;
            this.notes.push(issue(INFO, 'I_DEXPI_ITEM_WITHOUT_ID', [ref], {
              element: child.name, dexpiClass: child.attributes.ComponentClass ?? null, line: child.line,
            }));
          }
          if (child.name === 'Equipment') {
            if (ref !== child.attributes.ID) this.countNotImported('withoutId', child.name);
          } else {
            items.push(this.pipingItem(child, segment, ref));
            itemIds.add(ref);
          }
          chain.push({ ref });
        }
        if (segment.attributes.ID !== undefined) segments.push({ ref: segment.attributes.ID, items: chain.map((c) => c.ref).filter((r) => itemIds.has(r)) });
        const connection = firstChild(segment, 'Connection')?.attributes ?? {};
        const from = this.end(connection.FromID, segment);
        const to = this.end(connection.ToID, segment);
        const ends = [from, ...chain, to];
        // The end item may be the segment's own first or last item: one node, not two.
        const path = ends.filter((end, i) => i === 0 || end === null || ends[i - 1] === null || end.ref !== ends[i - 1].ref);
        const line = {
          segment: segment.attributes.ID ?? null,
          lineNumber: systemAttributes.LineNumber ?? segmentAttributes.LineNumber ?? null,
          fluidCode: segmentAttributes.FluidCode ?? systemAttributes.FluidCode ?? null,
          nominalSize: segmentAttributes.NominalDiameterRepresentation ?? systemAttributes.NominalDiameterRepresentation ?? null,
        };
        if (path.length === 2 && path[0] === null && path[1] === null) {
          links.push({ ...line, from: null, to: null });
          this.notes.push(issue(ERROR, 'E_DEXPI_OPEN_END', [line.segment ?? '?'], { lineNumber: line.lineNumber, end: 'both', after: null }));
          continue;
        }
        for (let i = 0; i + 1 < path.length; i++) {
          const [a, b] = [path[i], path[i + 1]];
          if (a === null && b === null) continue;
          links.push({ ...line, from: a, to: b });
          if (a === null || b === null) {
            this.notes.push(issue(ERROR, 'E_DEXPI_OPEN_END', [line.segment ?? '?'], {
              lineNumber: line.lineNumber, end: a === null ? 'from' : 'to', after: (a ?? b).ref,
            }));
          }
        }
      }
    }
    this.checkLinkTargets(links, itemIds);
    return { items, links, segments };
  }

  // End of a segment: the item named in the Connection, or null (open end). A named item that
  // does not exist is an error and an open end.
  end(id, segment) {
    if (id === undefined || id === '') return null;
    const nozzle = this.nozzles.get(id);
    if (nozzle) {
      const end = { ref: nozzle.equipment, nozzle: id };
      if (nozzle.chamber) end.chamber = nozzle.chamber;
      else if (this.equipmentById.get(nozzle.equipment).chambers.length > 1) {
        this.notes.push(issue(ERROR, 'E_DEXPI_NOZZLE_CHAMBER_UNKNOWN', [nozzle.equipment, id], {
          tag: this.equipmentById.get(nozzle.equipment).tag, nozzle: nozzle.tag, segment: segment.attributes.ID ?? null,
        }));
      }
      return end;
    }
    if (this.byId.has(id) && this.byId.get(id).name !== 'PipingNetworkSegment') return { ref: id };
    this.notes.push(issue(ERROR, 'E_DEXPI_UNKNOWN_REFERENCE', [segment.attributes.ID ?? '?'], {
      id, target: this.byId.get(id)?.name ?? null,
    }));
    return null;
  }

  // A link may end at an element that is neither a piping item nor equipment (e.g. an
  // instrument): not a node of the P&ID, so an error.
  checkLinkTargets(links, itemIds) {
    for (const link of links) {
      for (const key of ['from', 'to']) {
        const end = link[key];
        if (end === null || itemIds.has(end.ref) || this.equipmentById.has(end.ref)) continue;
        this.notes.push(issue(ERROR, 'E_DEXPI_UNKNOWN_REFERENCE', [link.segment ?? '?'], {
          id: end.ref, target: this.byId.get(end.ref)?.name ?? null,
        }));
        link[key] = null;
      }
    }
  }

  pipingItem(node, segment, ref = node.attributes.ID) {
    const attributes = attributesOf(node);
    const dexpiClass = node.attributes.ComponentClass ?? node.name;
    let classified = classifyPipingItem(dexpiClass);
    if (node.name === 'PropertyBreak') classified = { kind: 'fitting' };
    else if (TERMINAL_ELEMENTS.has(node.name)) classified = { kind: 'terminal' };
    else if (node.name !== 'PipingComponent' && classified.kind !== 'unknown') classified = { kind: 'unknown' };
    const item = {
      ref, element: node.name, dexpiClass, ...classified,
      tag: classified.kind === 'terminal' ? terminalTag(node, attributes) : componentTag(node, attributes),
      number: attributes.PipingComponentNumber ?? null,
      description: attributes.PipingComponentName ?? null,
      actuator: null,
      line: node.line,
    };
    if (classified.kind === 'valve') {
      item.actuator = this.actuatorOf(node, segment);
      if (item.actuator && item.tag === null) item.tag = item.actuator.tag;
      if (item.actuator?.source === 'segment') {
        this.notes.push(issue(WARNING, 'W_DEXPI_ACTUATOR_UNCLEAR', [ref], { dexpiClass, segment: segment.attributes.ID ?? null }));
      }
    }
    if (classified.kind === 'unknown') {
      this.notes.push(issue(ERROR, 'E_DEXPI_PIPING_CLASS_UNKNOWN', [ref], { dexpiClass, element: node.name, tag: item.tag }));
    }
    for (const part of node.children) {
      if ((part.name === 'Component' || part.name === 'Equipment') && !ACTUATOR_PARTS.has(part.attributes.ComponentClass)) {
        this.countNotImported('componentParts', part.attributes.ComponentClass ?? part.name);
      }
    }
    return item;
  }

  // Instruments with a measuring point. An instrumentation function without one (a switch, a
  // controller in the control room) is not imported (info); one whose measuring point cannot be
  // found is a warning.
  readInstruments() {
    const instruments = [];
    for (const node of this.root.children.filter((n) => n.name === 'ProcessInstrumentationFunction')) {
      const ref = node.attributes.ID;
      const attributes = attributesOf(node);
      const category = attributes.ProcessInstrumentationFunctionCategory ?? '';
      const functions = attributes.ProcessInstrumentationFunctions ?? '';
      const number = attributes.ProcessInstrumentationFunctionNumber ?? '';
      const type = `${category}${functions}`.trim();
      const tag = `${type}${number}`.trim() || node.attributes.TagName || null;
      const generators = [...descendants(node)].filter((n) => n.name === 'ProcessSignalGeneratingFunction');
      if (generators.length === 0) {
        this.countNotImported('instrumentFunctions', tag ?? ref);
        continue;
      }
      const locations = new Set();
      for (const generator of generators) {
        for (const target of associations(generator, 'is located in')) locations.add(target);
        for (const id of this.locatedIn.get(generator.attributes.ID) ?? []) locations.add(id);
      }
      const location = [...locations].map((id) => this.locationOf(id)).find(Boolean) ?? null;
      if (!location || type === '') {
        this.notes.push(issue(WARNING, 'W_DEXPI_INSTRUMENT_LOCATION', [ref ?? '?'], { tag, found: [...locations].sort() }));
        continue;
      }
      instruments.push({ ref, tag, type, location, line: node.line });
    }
    return instruments;
  }

  locationOf(id) {
    if (this.nozzles.has(id)) {
      const nozzle = this.nozzles.get(id);
      const location = { ref: nozzle.equipment, kind: 'equipment', nozzle: id };
      if (nozzle.chamber) location.chamber = nozzle.chamber;
      return location;
    }
    const element = this.byId.get(id);
    if (!element) return null;
    if (element.name === 'PipingNetworkSegment') return { ref: id, kind: 'segment' };
    if (this.equipmentById.has(id)) return { ref: id, kind: 'equipment' };
    if (SEGMENT_ITEMS.has(element.name)) return { ref: id, kind: 'item' };
    return null;
  }
}

function attributesOf(node) {
  const result = Object.create(null);
  if (!node) return result;
  for (const set of node.children.filter((c) => c.name === 'GenericAttributes')) {
    for (const attribute of set.children.filter((c) => c.name === 'GenericAttribute')) {
      const name = String(attribute.attributes.Name ?? '').replace(/AssignmentClass$/, '');
      const value = attribute.attributes.Value;
      // Multi-language attributes: the first one counts, English preferred.
      if (name === '' || value === undefined || value.trim() === '') continue;
      if (!(name in result) || attribute.attributes.Language === 'en') result[name] = value.trim();
    }
  }
  return result;
}

function associations(node, type) {
  if (!node) return [];
  return node.children.filter((c) => c.name === 'Association' && c.attributes.Type === type).map((c) => c.attributes.ItemID);
}

function equipmentTag(node, attributes) {
  if (attributes.TagName) return attributes.TagName;
  const composed = [attributes.TagNamePrefix, attributes.TagNameSequenceNumber, attributes.TagNameSuffix].filter(Boolean).join('');
  return composed || node.attributes.TagName?.trim() || null;
}

function componentTag(node, attributes) {
  return attributes.PositionNumber ?? (node.attributes.TagName?.trim() || null);
}

function terminalTag(node, attributes) {
  const reference = firstChild(node, 'PipeOffPageConnectorReference');
  const referenced = attributesOf(reference);
  return attributes.PipeOffPageConnectorNumber ?? attributes.PipeConnectorNumber ?? referenced.ReferencedConnectorNumber
    ?? (node.attributes.TagName?.trim() || null);
}
