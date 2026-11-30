// DEXPI 2.0 (root <Model>, objects with typed Data, Components and References) -> the same DEXPI
// plant as the 1.x reader (dexpi-proteus.js), so the import into the project and every check are
// reused unchanged (CLAUDE.md step 7c). Pure: a parsed XML tree in, data out. Nothing is left out
// silently: what is not recognised is listed in `notes`, with the same codes as for 1.x.
//
// Piping topology in 2.0: a PipingNetworkSegment holds its Items (valves, tees, off-page
// connectors, ...) and its Connections (Pipe, DirectPipingConnection). Every connection names the
// item at each end (SourceItem / TargetItem; a nozzle of equipment is an item too) and the node
// (port) of that item. A missing end is an open end. As in 1.x, ports do not count (the graph is
// undirected); a node is only used to find its item when the item is not given, and an item and a
// node that do not belong together make that end an open end (error): never guess where a pipe
// is connected.
//
// Classes are recognised by name only from the DEXPI specification (dexpi-classes.js); the
// package prefix ("Plant/Piping.") is not part of the class name.
import { ERROR, INFO, WARNING, issue, sortIssues } from './issues.js';
import {
  CHAMBER_CLASS, SPECIFIED_EQUIPMENT_CLASSES, classifyEquipment, classifyPipingItem, isDrivenPart,
} from './dexpi-classes.js';

// Connections that are pipe: they connect and never isolate. A connection of another class may
// in reality be open or detachable (a hose coupling): each of its ends becomes an open end with
// that class (decision of the user 2026-11-30), never a through line.
const CONNECTION_CLASSES = new Set(['Pipe', 'DirectPipingConnection']);
const NOZZLE_CLASSES = new Set(['Nozzle', 'ProcessNozzle', 'InstrumentNozzle', 'AccessNozzle']);
// Instrumentation objects that mean a valve is actuated when they refer to it or sit in it.
const ACTUATOR_CLASSES = new Set(['ActuatingSystem', 'ActuatingFunction', 'ControlledActuator', 'Positioner', 'Actuator', 'OperatedValveReference']);
// Components of the plant model and what they are when not imported (one info per kind).
const PLANT_MODEL_NOT_IMPORTED = Object.freeze({
  InstrumentationLoopFunctions: 'loops', PlantStructureItems: 'plantStructure', PlantStructure: 'plantStructure',
  SignalLines: 'signalLines', InformationFlows: 'signalLines', ProcessSignalGeneratingSystems: 'measuringSystems',
});
const PLANT_MODEL_READ = new Set(['ActuatingSystems', 'MetaData', 'PipingNetworkSystems', 'ProcessInstrumentationFunctions', 'TaggedPlantItems']);

export function readModel(root) {
  return new ModelReader(root).read();
}

// "Plant/Piping.BallValve" -> { prefix: 'Plant', package: 'Piping', name: 'BallValve' }.
export function parseType(type) {
  const [prefix, path = ''] = String(type ?? '').split('/');
  const dot = path.lastIndexOf('.');
  return { prefix, package: dot === -1 ? '' : path.slice(0, dot), name: dot === -1 ? path : path.slice(dot + 1) };
}

class ModelReader {
  constructor(root) {
    this.root = root;
    this.notes = [];
    this.notImported = new Map();
    this.byId = new Map(); // id -> Object element (outside the diagram)
    this.ownerOf = new Map(); // Object element -> the Object it is a component of
  }

  read() {
    const engineering = this.root.children.find((c) => c.name === 'Object' && parseType(c.attributes.type).name === 'EngineeringModel');
    const plantModel = engineering && components(engineering, 'ConceptualModel').find((o) => parseType(o.attributes.type).name === 'PlantModel');
    if (!plantModel) {
      this.notes.push(issue(ERROR, 'E_DEXPI_NO_PLANT_MODEL', []));
      return this.result(engineering, null, [], [], [], [], []);
    }
    this.index(engineering);
    this.countDiagram(engineering);
    for (const property of componentProperties(plantModel)) {
      if (PLANT_MODEL_READ.has(property)) continue;
      const count = components(plantModel, property).length;
      for (let i = 0; i < count; i++) this.countNotImported(PLANT_MODEL_NOT_IMPORTED[property] ?? 'unknownElements', PLANT_MODEL_NOT_IMPORTED[property] ? undefined : property);
    }
    this.readActuators(plantModel);
    const equipment = this.readEquipment(plantModel);
    const { items, links, segments } = this.readPiping(plantModel);
    const instruments = this.readInstruments(plantModel);
    for (const [kind, { count, names }] of this.notImported) {
      if (names.size === 0) this.notes.push(issue(INFO, 'I_DEXPI_NOT_IMPORTED', [], { kind, count }));
      else this.notes.push(issue(INFO, 'I_DEXPI_NOT_IMPORTED_NAMED', [], { kind, count, names: [...names].sort() }));
    }
    return this.result(engineering, plantModel, equipment, items, links, segments, instruments);
  }

  result(engineering, plantModel, equipment, items, links, segments, instruments) {
    const imports = this.root.children.filter((c) => c.name === 'Import');
    return {
      format: 'dexpi2',
      application: null,
      applicationVersion: null,
      schemaVersion: modelVersion(this.root),
      origin: {
        system: engineering ? data(engineering, 'OriginatingSystemName') : null,
        vendor: engineering ? data(engineering, 'OriginatingSystemVendorName') : null,
        version: engineering ? data(engineering, 'OriginatingSystemVersion') : null,
        date: engineering ? data(engineering, 'ExportDateTime') : null,
      },
      imports: imports.map((i) => i.attributes.source).filter(Boolean),
      drawing: plantModel ? this.readDrawing(plantModel) : { number: null, name: null, title: null, revision: null },
      equipment,
      items,
      links,
      segments,
      instruments,
      notes: sortIssues(this.notes),
    };
  }

  // Every object with an id, outside the diagram (graphics refer to plant objects, never the other
  // way round). An id used twice makes references ambiguous: error (the import refuses the file).
  index(engineering) {
    const visit = (node, owner) => {
      for (const child of node.children) {
        if (child.name === 'Components' && child.attributes.property === 'Diagram') continue;
        if (child.name === 'Object') {
          if (owner) this.ownerOf.set(child, owner);
          const id = child.attributes.id;
          if (id !== undefined) {
            if (this.byId.has(id)) this.notes.push(issue(ERROR, 'E_DEXPI_DUPLICATE_ID', [id], { line: child.line }));
            else this.byId.set(id, child);
          }
          visit(child, child);
        } else visit(child, owner);
      }
    };
    visit(engineering, null);
    // Ids inside the diagram may not repeat a plant id either.
    for (const diagram of engineering.children.filter((c) => c.name === 'Components' && c.attributes.property === 'Diagram')) {
      for (const node of objectsIn(diagram)) {
        const id = node.attributes.id;
        if (id !== undefined && this.byId.has(id)) this.notes.push(issue(ERROR, 'E_DEXPI_DUPLICATE_ID', [id], { line: node.line }));
      }
    }
  }

  countDiagram(engineering) {
    for (const diagram of engineering.children.filter((c) => c.name === 'Components' && c.attributes.property === 'Diagram')) {
      for (const node of objectsIn(diagram)) if (parseType(node.attributes.type).name !== 'PlantMetaData') this.countNotImported('graphics');
    }
  }

  countNotImported(kind, name) {
    const entry = this.notImported.get(kind) ?? { count: 0, names: new Set() };
    entry.count++;
    if (name) entry.names.add(name);
    this.notImported.set(kind, entry);
  }

  readDrawing(plantModel) {
    const meta = components(plantModel, 'MetaData')[0];
    return {
      number: meta ? data(meta, 'DrawingNumber') : null,
      name: meta ? data(meta, 'DrawingName') : null,
      title: meta ? data(meta, 'DrawingSubTitle') : null,
      revision: meta ? data(meta, 'RevisionNumber') : null,
    };
  }

  // Valve id -> { tag, failAction, source }. Conservative, as for 1.x: any sign of an actuator
  // makes a valve actuated (and so not isolating).
  readActuators(plantModel) {
    this.actuators = new Map();
    for (const system of components(plantModel, 'ActuatingSystems')) {
      const tag = data(system, 'ActuatingSystemNumber');
      let failAction = null;
      const valves = [];
      for (const part of objectsIn(system)) {
        const name = parseType(part.attributes.type).name;
        if (name === 'ControlledActuator') failAction = data(part, 'FailAction') ?? failAction;
        for (const ref of references(part, 'Valve')) valves.push(ref);
      }
      for (const ref of references(system, 'Valve')) valves.push(ref);
      for (const valve of valves) this.actuators.set(valve, { tag, failAction, source: 'actuatingSystem' });
    }
    // Any other actuator object that refers to a piping item.
    for (const node of this.byId.values()) {
      if (!ACTUATOR_CLASSES.has(parseType(node.attributes.type).name)) continue;
      for (const ref of allReferences(node)) {
        if (!this.actuators.has(ref) && this.byId.has(ref)) this.actuators.set(ref, { tag: null, failAction: null, source: 'reference' });
      }
    }
  }

  actuatorOf(node) {
    const id = node.attributes.id;
    if (this.actuators.has(id)) return this.actuators.get(id);
    const part = objectsIn(node).find((o) => ACTUATOR_CLASSES.has(parseType(o.attributes.type).name));
    return part ? { tag: null, failAction: null, source: 'part' } : null;
  }

  readEquipment(plantModel) {
    this.nozzles = new Map(); // nozzle id -> { equipment, chamber, tag }
    this.equipmentById = new Map();
    this.nodeOwner = new Map(); // PipingNode id -> the item or nozzle it belongs to
    const result = [];
    for (const node of components(plantModel, 'TaggedPlantItems')) {
      const equipment = this.equipmentItem(node);
      if (equipment) result.push(equipment);
    }
    return result;
  }

  equipmentItem(node) {
    const ref = node.attributes.id;
    const dexpiClass = parseType(node.attributes.type).name;
    if (ref === undefined) {
      this.countNotImported('withoutId', dexpiClass);
      return null;
    }
    const { kind, type } = classifyEquipment(dexpiClass);
    const equipment = {
      ref, dexpiClass, kind, type: type ?? null,
      tag: equipmentTag(node),
      description: data(node, 'EquipmentDescription'),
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
      for (const property of componentProperties(parent)) {
        for (const child of components(parent, property)) {
          const partClass = parseType(child.attributes.type).name;
          if (NOZZLE_CLASSES.has(partClass)) nozzles.push({ node: child, chamber });
          else if (partClass === CHAMBER_CLASS && child.attributes.id !== undefined) {
            equipment.chambers.push({ ref: child.attributes.id, name: data(child, 'SubTagName') });
            visit(child, child.attributes.id);
          } else if (partClass === 'PipingNode') {
            continue;
          } else {
            if (isDrivenPart(partClass)) {
              this.notes.push(issue(WARNING, 'W_DEXPI_DRIVEN_PART', [ref, child.attributes.id ?? ref], { dexpiClass: partClass, tag: equipment.tag }));
            } else this.countNotImported('equipmentParts', partClass);
            visit(child, chamber);
          }
        }
      }
    };
    visit(node, null);
    const chamberIds = new Set(equipment.chambers.map((c) => c.ref));
    for (const { node: nozzle, chamber } of nozzles) {
      const id = nozzle.attributes.id;
      if (id === undefined) {
        this.countNotImported('withoutId', parseType(nozzle.attributes.type).name);
        continue;
      }
      const referenced = references(nozzle, 'Chamber').find((c) => chamberIds.has(c)) ?? null;
      this.nozzles.set(id, { equipment: ref, chamber: chamber ?? referenced, tag: data(nozzle, 'SubTagName') });
      for (const portNode of components(nozzle, 'Nodes')) if (portNode.attributes.id) this.nodeOwner.set(portNode.attributes.id, id);
    }
    this.equipmentById.set(ref, equipment);
    return equipment;
  }

  readPiping(plantModel) {
    const items = [];
    const links = [];
    const segments = [];
    const itemIds = new Set();
    this.connectionOf = new Map(); // connection id -> segment id
    for (const system of components(plantModel, 'PipingNetworkSystems')) {
      for (const property of componentProperties(system)) {
        if (property === 'Segments') continue;
        for (const child of components(system, property)) {
          const name = parseType(child.attributes.type).name;
          // A property break sits between segments, as in 1.x: a fitting.
          if (name === 'PropertyBreak' && child.attributes.id !== undefined) {
            items.push(this.pipingItem(child, child.attributes.id));
            itemIds.add(child.attributes.id);
          } else this.countNotImported('unknownElements', name);
        }
      }
      for (const segment of components(system, 'Segments')) {
        for (const property of componentProperties(segment)) {
          if (property !== 'Items' && property !== 'Connections') {
            for (const child of components(segment, property)) this.countNotImported('unknownElements', parseType(child.attributes.type).name);
          }
        }
        const inSegment = [];
        if (segment.attributes.id !== undefined) segments.push({ ref: segment.attributes.id, items: inSegment });
        for (const child of components(segment, 'Items')) {
          let ref = child.attributes.id;
          if (ref === undefined) {
            // Without an id no connection can refer to it: it cannot be placed in the line.
            ref = `#line-${child.line}`;
            this.notes.push(issue(WARNING, 'W_DEXPI_ITEM_WITHOUT_ID', [ref], { dexpiClass: parseType(child.attributes.type).name, line: child.line }));
          }
          items.push(this.pipingItem(child, ref));
          itemIds.add(ref);
          inSegment.push(ref);
          for (const portNode of components(child, 'Nodes')) if (portNode.attributes.id) this.nodeOwner.set(portNode.attributes.id, ref);
        }
      }
    }
    // Connections only after every item and node is known: a connection may end at an item of a
    // segment further on in the file.
    for (const system of components(plantModel, 'PipingNetworkSystems')) {
      for (const segment of components(system, 'Segments')) {
        const line = {
          segment: segment.attributes.id ?? null,
          lineNumber: data(system, 'LineNumber') ?? data(segment, 'LineNumber'),
          fluidCode: data(segment, 'FluidCode') ?? data(system, 'FluidCode'),
          nominalSize: data(segment, 'NominalDiameterRepresentation') ?? data(system, 'NominalDiameterRepresentation'),
        };
        for (const connection of components(segment, 'Connections')) {
          const name = parseType(connection.attributes.type).name;
          if (connection.attributes.id) this.connectionOf.set(connection.attributes.id, line.segment);
          const from = this.end(connection, 'Source', line);
          const to = this.end(connection, 'Target', line);
          if (!CONNECTION_CLASSES.has(name)) {
            // Each end of an unknown connection ends at an open end carrying its class.
            this.notes.push(issue(ERROR, 'E_DEXPI_CONNECTION_CLASS_UNKNOWN', [line.segment ?? '?'], { dexpiClass: name, lineNumber: line.lineNumber }));
            const base = connection.attributes.id ?? `#line-${connection.line}`;
            for (const [side, end] of [['from', from], ['to', to]]) {
              if (end === null) continue;
              const ref = `${base}@${side}`;
              items.push({ ref, element: name, dexpiClass: name, kind: 'unknownConnection', tag: null, number: null, description: null, actuator: null, line: connection.line });
              itemIds.add(ref);
              links.push({ ...line, from: end, to: { ref } });
            }
            continue;
          }
          const link = { ...line, ...(connection.attributes.id ? { connection: connection.attributes.id } : {}), from, to };
          links.push(link);
          if (from === null || to === null) {
            this.notes.push(issue(ERROR, 'E_DEXPI_OPEN_END', [line.segment ?? '?'], {
              lineNumber: line.lineNumber, end: from === null && to === null ? 'both' : from === null ? 'from' : 'to', after: (from ?? to)?.ref ?? null,
            }));
          }
        }
      }
    }
    this.checkLinkTargets(links, itemIds);
    return { items, links, segments };
  }

  // One end of a connection: the item (or the equipment of a nozzle), or null (open end).
  end(connection, side, line) {
    const itemRef = references(connection, `${side}Item`)[0];
    const nodeRef = references(connection, `${side}Node`)[0];
    const owner = nodeRef !== undefined ? this.nodeOwner.get(nodeRef) : undefined;
    if (itemRef === undefined && nodeRef === undefined) return null;
    if (itemRef !== undefined && nodeRef !== undefined && owner !== itemRef) {
      this.notes.push(issue(ERROR, 'E_DEXPI_CONNECTION_AMBIGUOUS', [line.segment ?? '?'], { item: itemRef, node: nodeRef, lineNumber: line.lineNumber }));
      return null;
    }
    const id = itemRef ?? owner;
    if (id === undefined) {
      this.notes.push(issue(ERROR, 'E_DEXPI_UNKNOWN_REFERENCE', [line.segment ?? '?'], { id: nodeRef, target: null }));
      return null;
    }
    const nozzle = this.nozzles.get(id);
    if (nozzle) {
      const end = { ref: nozzle.equipment, nozzle: id };
      if (nozzle.chamber) end.chamber = nozzle.chamber;
      else if (this.equipmentById.get(nozzle.equipment).chambers.length > 1) {
        this.notes.push(issue(ERROR, 'E_DEXPI_NOZZLE_CHAMBER_UNKNOWN', [nozzle.equipment, id], {
          tag: this.equipmentById.get(nozzle.equipment).tag, nozzle: nozzle.tag, segment: line.segment,
        }));
      }
      return end;
    }
    if (this.byId.has(id)) return { ref: id };
    this.notes.push(issue(ERROR, 'E_DEXPI_UNKNOWN_REFERENCE', [line.segment ?? '?'], { id, target: null }));
    return null;
  }

  // A connection may end at an object that is neither a piping item nor equipment (e.g. an
  // instrument): not a node of the P&ID, so an error and an open end.
  checkLinkTargets(links, itemIds) {
    for (const link of links) {
      for (const key of ['from', 'to']) {
        const end = link[key];
        if (end === null || itemIds.has(end.ref) || this.equipmentById.has(end.ref)) continue;
        this.notes.push(issue(ERROR, 'E_DEXPI_UNKNOWN_REFERENCE', [link.segment ?? '?'], {
          id: end.ref, target: this.byId.has(end.ref) ? parseType(this.byId.get(end.ref).attributes.type).name : null,
        }));
        link[key] = null;
      }
    }
  }

  pipingItem(node, ref) {
    const dexpiClass = parseType(node.attributes.type).name;
    const classified = dexpiClass === 'PropertyBreak' ? { kind: 'fitting' } : classifyPipingItem(dexpiClass);
    const item = {
      ref, element: dexpiClass, dexpiClass, ...classified,
      tag: classified.kind === 'terminal' ? terminalTag(node) : (data(node, 'PositionNumber') ?? data(node, 'TagName')),
      number: data(node, 'PipingComponentNumber'),
      description: data(node, 'PipingComponentName'),
      actuator: null,
      line: node.line,
    };
    if (classified.kind === 'valve') {
      item.actuator = this.actuatorOf(node);
      if (item.actuator && item.tag === null) item.tag = item.actuator.tag;
    }
    if (classified.kind === 'unknown') {
      this.notes.push(issue(ERROR, 'E_DEXPI_PIPING_CLASS_UNKNOWN', [ref], { dexpiClass, element: dexpiClass, tag: item.tag }));
    }
    for (const property of componentProperties(node)) {
      if (property === 'Nodes') continue;
      for (const part of components(node, property)) {
        const partClass = parseType(part.attributes.type).name;
        if (!ACTUATOR_CLASSES.has(partClass)) this.countNotImported('componentParts', partClass);
      }
    }
    return item;
  }

  // Instruments with a measuring point (SensingLocation of a signal generating function), as for
  // 1.x: without one not imported (info); a measuring point that cannot be found is a warning.
  readInstruments(plantModel) {
    const instruments = [];
    for (const node of components(plantModel, 'ProcessInstrumentationFunctions')) {
      const ref = node.attributes.id;
      const type = `${data(node, 'ProcessInstrumentationFunctionCategory') ?? ''}${data(node, 'ProcessInstrumentationFunctions') ?? ''}`.trim();
      const tag = `${type}${data(node, 'ProcessInstrumentationFunctionNumber') ?? ''}`.trim() || null;
      const generators = objectsIn(node).filter((o) => parseType(o.attributes.type).name === 'ProcessSignalGeneratingFunction');
      if (generators.length === 0) {
        this.countNotImported('instrumentFunctions', tag ?? ref);
        continue;
      }
      const locations = new Set(generators.flatMap((g) => references(g, 'SensingLocation')));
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
    const nodeOwner = this.nodeOwner.get(id);
    if (nodeOwner !== undefined) return this.locationOf(nodeOwner);
    if (this.nozzles.has(id)) {
      const nozzle = this.nozzles.get(id);
      const location = { ref: nozzle.equipment, kind: 'equipment', nozzle: id };
      if (nozzle.chamber) location.chamber = nozzle.chamber;
      return location;
    }
    if (this.equipmentById.has(id)) return { ref: id, kind: 'equipment' };
    // On a piece of pipe: exactly that line (the import maps a connection id to its own line).
    if (this.connectionOf.has(id)) return { ref: id, kind: 'pipe' };
    const element = this.byId.get(id);
    if (!element) return null;
    const name = parseType(element.attributes.type).name;
    if (name === 'PipingNetworkSegment') return { ref: id, kind: 'segment' };
    if (this.ownerOf.get(element) && parseType(this.ownerOf.get(element).attributes.type).name === 'PipingNetworkSegment') return { ref: id, kind: 'item' };
    return null;
  }
}

// ---------- reading the generic structure ----------

function componentProperties(node) {
  return [...new Set(node.children.filter((c) => c.name === 'Components').map((c) => c.attributes.property))];
}

function components(node, property) {
  return node.children
    .filter((c) => c.name === 'Components' && c.attributes.property === property)
    .flatMap((c) => c.children.filter((o) => o.name === 'Object'));
}

// Every Object below the node (not the node itself).
function objectsIn(node) {
  const result = [];
  const visit = (n) => {
    for (const child of n.children) {
      if (child.name === 'Object') result.push(child);
      visit(child);
    }
  };
  visit(node);
  return result;
}

// Ids in <References property objects="#a #b">, without the "#".
function references(node, property) {
  return node.children
    .filter((c) => c.name === 'References' && c.attributes.property === property)
    .flatMap((c) => String(c.attributes.objects ?? '').split(/\s+/).filter(Boolean).map((r) => r.replace(/^#/, '')));
}

function allReferences(node) {
  return node.children
    .filter((c) => c.name === 'References')
    .flatMap((c) => String(c.attributes.objects ?? '').split(/\s+/).filter(Boolean).map((r) => r.replace(/^#/, '')));
}

// The value of <Data property> as a string: text of String/Integer/Double/DateTime, the last part
// of a DataReference (an enumeration literal such as FailClose); null when absent or empty.
function data(node, property) {
  const element = node.children.find((c) => c.name === 'Data' && c.attributes.property === property);
  const value = element?.children[0];
  if (!value) return null;
  let text = null;
  if (value.name === 'DataReference') text = String(value.attributes.data ?? '').split('.').pop();
  else if (['String', 'Integer', 'Double', 'DateTime', 'Boolean'].includes(value.name)) text = value.text;
  text = text?.trim();
  return text ? text : null;
}

function equipmentTag(node) {
  const tag = data(node, 'TagName');
  if (tag) return tag;
  const composed = [data(node, 'TagNamePrefix'), data(node, 'TagNameSequenceNumber'), data(node, 'TagNameSuffix')].filter(Boolean).join('');
  return composed || null;
}

function terminalTag(node) {
  return data(node, 'PipeOffPageConnectorNumber') ?? data(node, 'PipeConnectorNumber') ?? data(node, 'TagName');
}

// "https://data.dexpi.org/models/2.0.1/Plant.xml" -> "2.0.1"; null when no DEXPI import says.
export function modelVersion(root) {
  for (const node of root.children.filter((c) => c.name === 'Import')) {
    const match = /dexpi\.org\/models\/(\d+(?:\.\d+)*)\//i.exec(node.attributes.source ?? '');
    if (match) return match[1];
  }
  return null;
}
