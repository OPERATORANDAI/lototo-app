// Catalogue of variants of examples/unit-101.json, each with its expected outcome.
// Every new safety rule gets a variant here (see CLAUDE.md).
//
// expect.refused    error codes with which validateProject refuses the project (step 2).
//                   Variants without it must pass validateProject without errors, so that
//                   they fail only on the isolation rule they are meant to exercise.
// expect.isolation  expected isolation result for `target` (test/isolation.test.js):
//                   ok, isolation points, errors (exact set), warnings and infos (at least
//                   these), optionally energySources. An issue may also pin params.path or
//                   params.section, or all its params; `absent` lists codes that must not
//                   occur. Section refs are the sorted section members: line and node
//                   ids, and "<equipment>#<side>" for an equipment side.

import { bytesToBase64 } from '../../src/core/drawing-file.js';
import { sha256HexBytes } from '../../src/core/hash.js';

const DWG = 'PID-101';
const SIGNED = { by: 'Demo Approver', on: '2026-10-01' };

function find(project, collection, id) {
  const item = project[collection].find((x) => x.id === id);
  if (!item) throw new Error(`variant setup: ${collection}/${id} not found`);
  return item;
}

function remove(project, collection, ...ids) {
  for (const id of ids) {
    const i = project[collection].findIndex((x) => x.id === id);
    if (i < 0) throw new Error(`variant setup: ${collection}/${id} not found`);
    project[collection].splice(i, 1);
  }
}

const valve = (id, type, extra = {}) => ({ id, tag: id, type, drawing: DWG, ...extra });
const line = (id, from, to, extra = {}) => ({ id, tag: id, from, to, drawing: DWG, ...extra });
const junction = (id) => ({ id, tag: id, drawing: DWG });
const terminal = (id, kind, connectsTo) => ({ id, tag: id, kind, connectsTo, drawing: DWG });
const point = (id, attachedTo, destination, extra = {}) => ({ id, tag: id, attachedTo, destination, drawing: DWG, ...extra });
const override = (section, method, side) => ({ section, ...(side && { side }), method, ...SIGNED });

const PUMP_SECTION = ['L-103', 'L-104', 'P-101'];
const DISCHARGE_SECTION = ['L-105'];
const E101_PROCESS_SECTION = ['E-101#process', 'L-106', 'L-107'];
const E101_CW_SECTION = ['E-101#cooling-water', 'L-110', 'L-111'];
const V101_SECTION = ['L-101', 'L-102', 'V-101'];

// Junction T-001 splits the discharge line L-105 (NRV-101 -> HV-102); both parts keep its line
// number, and the drain and vent stay on the first part.
function splitDischargeLine(p, { tag }) {
  p.junctions.push({ id: 'T-001', ...(tag && { tag }), drawing: DWG });
  find(p, 'lines', 'L-105').to = 'T-001';
  p.lines.push(line('L-113', 'T-001', 'HV-102', { tag: '2"-P-105' }));
}

// PSV-101 on V-101 without inlet block valve, discharging to the flare header or atmosphere.
function addReliefValve(p, { outletValve, outletDrainVent, toAtmosphere }) {
  p.valves.push(valve('PSV-101', 'safety', { description: 'V-101 relief valve' }));
  p.lines.push(line('L-121', 'V-101', 'PSV-101'));
  if (toAtmosphere) {
    p.terminals.push(terminal('ATM-01', 'atmosphere', 'Tail pipe to safe location'));
    p.lines.push(line('L-122', 'PSV-101', 'ATM-01'));
    return;
  }
  p.terminals.push(terminal('FL-01', 'off-page', 'Flare header'));
  if (!outletValve) {
    p.lines.push(line('L-122', 'PSV-101', 'FL-01'));
    return;
  }
  p.valves.push(valve('HV-108', 'manual', { body: 'gate', description: 'PSV-101 outlet isolation' }));
  p.lines.push(line('L-122', 'PSV-101', 'HV-108'), line('L-123', 'HV-108', 'FL-01'));
  if (outletDrainVent) {
    p.drains.push(point('DR-108', 'L-122', 'open-drain'));
    p.vents.push(point('VT-108', 'L-122', 'atmosphere'));
  }
}

// HV-102 as actuated valve with a given fail position (undefined = not stated), VT-101 removed.
// Actuator air is registered unless withoutActuatorEnergy.
function actuatedHv102WithoutDischargeVent(p, type, failPosition, { withoutActuatorEnergy = false } = {}) {
  const hv102 = find(p, 'valves', 'HV-102');
  hv102.type = type;
  delete hv102.body;
  if (failPosition === undefined) delete hv102.failPosition;
  else hv102.failPosition = failPosition;
  remove(p, 'vents', 'VT-101');
  if (!withoutActuatorEnergy) p.energySources.push(structuredClone(actuatorAir));
}

// Single-sided electric heater H-201 with its own isolation, drain, vent and power supply.
function addElectricHeater(p, { withEnergySource }) {
  p.equipment.push({ id: 'H-201', tag: 'H-201', type: 'electric-heater', description: 'Trace heater skid', drawing: DWG });
  p.valves.push(valve('HV-201', 'manual', { body: 'ball' }), valve('HV-202', 'manual', { body: 'ball' }));
  p.terminals.push(terminal('OPC-21', 'off-page', 'Supply'), terminal('OPC-22', 'off-page', 'Return'));
  p.lines.push(
    line('L-201', 'OPC-21', 'HV-201'),
    line('L-202', 'HV-201', 'H-201'),
    line('L-203', 'H-201', 'HV-202'),
    line('L-204', 'HV-202', 'OPC-22'),
  );
  p.drains.push(point('DR-201', 'H-201', 'open-drain'));
  p.vents.push(point('VT-201', 'H-201', 'atmosphere'));
  if (withEnergySource) {
    p.energySources.push({
      id: 'ES-201', tag: 'H-201-PWR', kind: 'electrical', feeds: ['H-201'], rating: '400 V',
      isolationDevice: { type: 'isolator-switch', tag: 'IS-201', location: 'Local isolator at skid' },
    });
  }
}

// E-101 without sides: every side reference removed as well.
function removeE101Sides(p) {
  delete find(p, 'equipment', 'E-101').sides;
  for (const l of p.lines) { delete l.fromSide; delete l.toSide; }
  for (const a of [...p.drains, ...p.vents]) delete a.side;
}

const DISCHARGE_VENT_ERROR = {
  ok: false, points: ['HV-101', 'HV-103', 'HV-104', 'HV-105'],
  errors: [{ code: 'E_NO_VENT', refs: DISCHARGE_SECTION }],
  warnings: [{ code: 'W_OTHER_EQUIPMENT_IN_ENVELOPE', refs: ['E-101'] }],
};

// HV-101 removed: V-101 connects directly to P-101.
function removeSuctionValve(p) {
  remove(p, 'valves', 'HV-101');
  remove(p, 'lines', 'L-103');
  find(p, 'lines', 'L-102').to = 'P-101';
}

function makeHv102OnOff(p, overrideFields) {
  const hv102 = find(p, 'valves', 'HV-102');
  hv102.type = 'on-off';
  hv102.failPosition = 'FC';
  if (overrideFields) {
    hv102.isolationOverride = { canIsolate: true, reason: 'Site procedure LOTOTO-07', ...SIGNED, ...overrideFields };
  }
}

const actuatorAir = {
  id: 'ES-IA-102', tag: 'IA-102', kind: 'pneumatic', feeds: ['HV-102'], rating: '6 barg',
  isolationDevice: { type: 'valve', tag: 'IA-102-V1', location: 'Instrument air manifold, rack 2' },
};

export const BASE_EXPECTATIONS = {
  'P-101': {
    ok: true,
    points: ['HV-101', 'HV-102'],
    envelopeNodes: ['NRV-101', 'P-101'],
    envelopeLines: ['L-103', 'L-104', 'L-105'],
    sections: [PUMP_SECTION, DISCHARGE_SECTION],
    drains: ['DR-101', 'DR-103'],
    vents: ['VT-101', 'VT-103'],
    instruments: ['PI-101'],
    energySources: ['ES-101'],
    errors: [],
    warnings: [{ code: 'W_NO_PRESSURE_GAUGE', refs: DISCHARGE_SECTION }],
  },
  'V-101': {
    ok: true,
    points: ['HV-100', 'HV-101'],
    envelopeNodes: ['V-101'],
    envelopeLines: ['L-101', 'L-102'],
    sections: [['L-101', 'L-102', 'V-101']],
    drains: ['DR-100'],
    vents: ['VT-100'],
    instruments: [],
    energySources: [],
    errors: [],
    warnings: [{ code: 'W_NO_PRESSURE_GAUGE', refs: V101_SECTION }],
  },
  'E-101': {
    ok: true,
    points: ['HV-102', 'HV-103', 'HV-104', 'HV-105'],
    envelopeNodes: ['E-101'],
    envelopeLines: ['L-106', 'L-107', 'L-110', 'L-111'],
    sections: [E101_CW_SECTION, E101_PROCESS_SECTION],
    drains: ['DR-102', 'DR-104'],
    vents: ['VT-102', 'VT-104'],
    instruments: [],
    energySources: [],
    errors: [],
    warnings: [
      { code: 'W_NO_PRESSURE_GAUGE', refs: E101_CW_SECTION },
      { code: 'W_NO_PRESSURE_GAUGE', refs: E101_PROCESS_SECTION },
    ],
  },
};

export const VARIANTS = [
  {
    id: 'M1', description: 'no drawings at all', target: 'P-101',
    apply(p) { p.drawings = []; },
    expect: { refused: ['E_NO_PID'] },
  },
  {
    id: 'M2', description: 'drawing revision empty', target: 'P-101',
    apply(p) { p.drawings[0].revision = ''; },
    expect: { refused: ['E_PID_METADATA_INCOMPLETE'] },
  },
  {
    id: 'M2b', description: 'as-built verifier is only whitespace', target: 'P-101',
    apply(p) { p.drawings[0].asBuiltVerifiedBy = '   '; },
    expect: { refused: ['E_PID_METADATA_INCOMPLETE'] },
  },
  {
    id: 'M2c', description: 'revision date does not exist (2026-02-30)', target: 'P-101',
    apply(p) { p.drawings[0].revisionDate = '2026-02-30'; },
    expect: { refused: ['E_INVALID_DATE'] },
  },
  {
    id: 'M3', description: 'HV-101 removed: V-101 joins the P-101 envelope', target: 'P-101',
    apply: removeSuctionValve,
    expect: {
      isolation: {
        ok: true, points: ['HV-100', 'HV-102'], errors: [],
        warnings: [{ code: 'W_OTHER_EQUIPMENT_IN_ENVELOPE', refs: ['V-101'] }],
      },
    },
  },
  {
    id: 'M4', description: 'HV-101 and HV-100 removed: unisolated path to OPC-01', target: 'P-101',
    apply(p) {
      removeSuctionValve(p);
      remove(p, 'valves', 'HV-100');
      remove(p, 'lines', 'L-101');
      find(p, 'lines', 'L-100').to = 'V-101';
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-102'],
        errors: [{ code: 'E_UNISOLATED_PATH', refs: ['OPC-01'], path: ['P-101', 'V-101', 'OPC-01'] }],
        warnings: [{ code: 'W_OTHER_EQUIPMENT_IN_ENVELOPE', refs: ['V-101'] }],
      },
    },
  },
  {
    id: 'M5', description: 'HV-102 is a check valve: envelope grows through E-101', target: 'P-101',
    apply(p) { find(p, 'valves', 'HV-102').type = 'check'; },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-103', 'HV-104', 'HV-105'], errors: [],
        warnings: [{ code: 'W_OTHER_EQUIPMENT_IN_ENVELOPE', refs: ['E-101'] }],
      },
    },
  },
  {
    id: 'M6', description: 'HV-101 is a control valve: envelope grows into V-101', target: 'P-101',
    apply(p) { find(p, 'valves', 'HV-101').type = 'control'; },
    expect: {
      isolation: {
        ok: true, points: ['HV-100', 'HV-102'], errors: [],
        warnings: [{ code: 'W_OTHER_EQUIPMENT_IN_ENVELOPE', refs: ['V-101'] }],
      },
    },
  },
  {
    id: 'M7', description: 'HV-102 has an unknown valve type', target: 'P-101',
    apply(p) { Object.assign(find(p, 'valves', 'HV-102'), { type: 'unknown', sourceType: 'ThreeWayValve' }); },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-103', 'HV-104', 'HV-105'],
        errors: [{ code: 'E_UNKNOWN_VALVE_TYPE', refs: ['HV-102'] }],
        warnings: [{ code: 'W_OTHER_EQUIPMENT_IN_ENVELOPE', refs: ['E-101'] }],
      },
    },
  },
  {
    id: 'M8', description: 'L-105 missing: NRV-101 has one connection', target: 'P-101',
    apply(p) {
      remove(p, 'lines', 'L-105');
      remove(p, 'vents', 'VT-101');
      remove(p, 'drains', 'DR-103');
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-101'],
        errors: [{ code: 'E_MISSING_CONNECTION', refs: ['NRV-101'] }], warnings: [],
      },
    },
  },
  {
    id: 'M9', description: 'pump without energy source', target: 'P-101',
    apply(p) { remove(p, 'energySources', 'ES-101'); },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'],
        errors: [{ code: 'E_NO_ENERGY_SOURCE', refs: ['P-101'] }], warnings: [],
      },
    },
  },
  {
    id: 'M10', description: 'energy source without isolation device', target: 'P-101',
    apply(p) { delete find(p, 'energySources', 'ES-101').isolationDevice; },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'],
        errors: [{ code: 'E_ENERGY_NOT_ISOLATABLE', refs: ['ES-101'] }], warnings: [],
      },
    },
  },
  {
    id: 'M11', description: 'line references a node that does not exist', target: 'P-101',
    apply(p) { find(p, 'lines', 'L-105').to = 'HV-999'; },
    expect: { refused: ['E_LINE_ENDPOINT_UNKNOWN'] },
  },
  {
    id: 'M12', description: 'duplicate id', target: 'P-101',
    apply(p) { p.valves.push(valve('HV-101', 'manual', { tag: 'HV-199' })); },
    expect: { refused: ['E_DUPLICATE_ID'] },
  },
  {
    id: 'M13', description: 'manual bypass HV-106 around HV-102', target: 'P-101',
    apply(p) {
      p.junctions.push(junction('J-1'), junction('J-2'));
      p.valves.push(valve('HV-106', 'manual', { body: 'globe', description: 'HV-102 bypass' }));
      find(p, 'lines', 'L-105').to = 'J-1';
      const l106 = find(p, 'lines', 'L-106');
      l106.to = 'J-2';
      delete l106.toSide;
      p.lines.push(
        line('L-113', 'J-1', 'HV-102'),
        line('L-114', 'J-2', 'E-101', { toSide: 'process' }),
        line('L-115', 'J-1', 'HV-106'),
        line('L-116', 'HV-106', 'J-2'),
      );
    },
    expect: {
      isolation: { ok: true, points: ['HV-101', 'HV-102', 'HV-106'], errors: [], warnings: [] },
    },
  },
  {
    id: 'M14', description: 'warm-up bypass HV-107 around NRV-101 lies inside the envelope', target: 'P-101',
    apply(p) {
      p.junctions.push(junction('J-3'), junction('J-4'));
      p.valves.push(valve('HV-107', 'manual', { body: 'globe', description: 'NRV-101 warm-up bypass' }));
      find(p, 'lines', 'L-104').to = 'J-3';
      find(p, 'lines', 'L-105').to = 'J-4';
      p.lines.push(
        line('L-117', 'J-3', 'NRV-101'),
        line('L-118', 'J-4', 'HV-102'),
        line('L-119', 'J-3', 'HV-107'),
        line('L-120', 'HV-107', 'J-4'),
      );
      // L-105 now runs NRV-101 -> J-4; its drain and vent stay downstream of NRV-101.
    },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [], warnings: [],
        infos: [{ code: 'I_ISOLATOR_INSIDE_ENVELOPE', refs: ['HV-107'] }],
      },
    },
  },
  {
    id: 'M14b', description: 'as M14 without VT-103: closed warm-up bypass HV-107 splits, VT-101 does not count', target: 'P-101',
    apply(p) {
      VARIANT_BY_ID.M14.apply(p);
      remove(p, 'vents', 'VT-103');
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'], warnings: [],
        errors: [{ code: 'E_NO_VENT', refs: ['J-3', 'L-103', 'L-104', 'L-117', 'L-119', 'P-101'] }],
      },
    },
  },
  {
    id: 'M15', description: 'pump casing drain goes to a closed drain header', target: 'P-101',
    apply(p) { find(p, 'drains', 'DR-101').destination = 'closed-drain'; },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [{ code: 'W_BACKFLOW_FROM_HEADER', refs: ['DR-101'] }],
      },
    },
  },
  {
    id: 'M16', description: 'no drain or vent anywhere in the P-101 envelope', target: 'P-101',
    apply(p) {
      remove(p, 'drains', 'DR-101', 'DR-103');
      remove(p, 'vents', 'VT-101', 'VT-103');
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'], warnings: [],
        errors: [
          { code: 'E_NO_DRAIN', refs: DISCHARGE_SECTION },
          { code: 'E_NO_DRAIN', refs: PUMP_SECTION },
          { code: 'E_NO_VENT', refs: DISCHARGE_SECTION },
          { code: 'E_NO_VENT', refs: PUMP_SECTION },
        ],
      },
    },
  },
  {
    id: 'M16b', description: 'as M16, every section overridden with an alternative method', target: 'P-101',
    apply(p) {
      VARIANT_BY_ID.M16.apply(p);
      find(p, 'equipment', 'P-101').lototoOverrides = {
        noDrain: [override('P-101', 'Drain via loosened casing flange into tray'), override('L-105', 'Drain via PI connection')],
        noVent: [override('L-104', 'Vent via PI-101 connection'), override('L-105', 'Vent via loosened flange')],
      };
    },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [
          { code: 'W_NO_DRAIN_OVERRIDDEN', refs: DISCHARGE_SECTION },
          { code: 'W_NO_DRAIN_OVERRIDDEN', refs: PUMP_SECTION },
          { code: 'W_NO_VENT_OVERRIDDEN', refs: DISCHARGE_SECTION },
          { code: 'W_NO_VENT_OVERRIDDEN', refs: PUMP_SECTION },
        ],
      },
    },
  },
  {
    id: 'M17', description: 'HV-102 is on-off without override: not an isolation point', target: 'P-101',
    apply(p) { makeHv102OnOff(p); },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-103', 'HV-104', 'HV-105'], errors: [],
        warnings: [{ code: 'W_OTHER_EQUIPMENT_IN_ENVELOPE', refs: ['E-101'] }],
      },
    },
  },
  {
    id: 'M17b', description: 'HV-102 on-off with complete override and isolatable actuator air', target: 'P-101',
    apply(p) {
      makeHv102OnOff(p, { mechanicalLock: 'Handwheel locked with chain and padlock' });
      p.energySources.push(structuredClone(actuatorAir));
    },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        energySources: ['ES-101', 'ES-IA-102'],
        warnings: [{ code: 'W_ACTUATED_ISOLATION', refs: ['HV-102'] }],
      },
    },
  },
  {
    id: 'M17c', description: 'HV-102 override without mechanical lock', target: 'P-101',
    apply(p) {
      makeHv102OnOff(p, {});
      p.energySources.push(structuredClone(actuatorAir));
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'],
        errors: [{ code: 'E_OVERRIDE_INCOMPLETE', refs: ['HV-102'] }],
        warnings: [{ code: 'W_ACTUATED_ISOLATION', refs: ['HV-102'] }],
      },
    },
  },
  {
    id: 'M17d', description: 'HV-102 override without registered actuator energy', target: 'P-101',
    apply(p) { makeHv102OnOff(p, { mechanicalLock: 'Handwheel locked with chain and padlock' }); },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'],
        errors: [{ code: 'E_ACTUATOR_ENERGY_MISSING', refs: ['HV-102'] }],
        warnings: [{ code: 'W_ACTUATED_ISOLATION', refs: ['HV-102'] }],
      },
    },
  },
  {
    id: 'M18', description: 'every collection in reverse order', target: 'P-101',
    apply(p) {
      for (const value of Object.values(p)) if (Array.isArray(value)) value.reverse();
    },
    expect: { isolation: { sameAsBase: true } },
  },
  {
    id: 'M19', description: 'target is a valve, not equipment', target: 'HV-101',
    apply() {},
    expect: { isolation: { refused: ['E_TARGET_NOT_EQUIPMENT'] } },
  },
  {
    id: 'M20', description: 'override makes check valve NRV-101 isolating', target: 'P-101',
    apply(p) {
      find(p, 'valves', 'NRV-101').isolationOverride = { canIsolate: true, reason: 'test', ...SIGNED };
    },
    expect: { refused: ['E_OVERRIDE_NOT_ALLOWED'] },
  },
  {
    id: 'M21', description: 'pump casing vent VT-103 missing; VT-101 behind NRV-101 does not count', target: 'P-101',
    apply(p) { remove(p, 'vents', 'VT-103'); },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'], warnings: [],
        errors: [{ code: 'E_NO_VENT', refs: PUMP_SECTION }],
      },
    },
  },
  {
    id: 'M21b', description: 'as M21, pump section overridden with an alternative method', target: 'P-101',
    apply(p) {
      remove(p, 'vents', 'VT-103');
      find(p, 'equipment', 'P-101').lototoOverrides = { noVent: [override('L-104', 'Vent via PI-101 connection')] };
    },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [{ code: 'W_NO_VENT_OVERRIDDEN', refs: PUMP_SECTION }],
      },
    },
  },
  {
    id: 'M21c', description: 'as M21, override points at the check valve itself', target: 'P-101',
    apply(p) {
      remove(p, 'vents', 'VT-103');
      find(p, 'equipment', 'P-101').lototoOverrides = { noVent: [override('NRV-101', 'Vent via NRV-101')] };
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'], warnings: [],
        errors: [
          { code: 'E_NO_VENT', refs: PUMP_SECTION },
          { code: 'E_OVERRIDE_SECTION_INVALID', refs: ['P-101'], section: 'NRV-101' },
        ],
      },
    },
  },
  {
    id: 'M21d', description: 'as M21, override points outside the envelope (stale)', target: 'P-101',
    apply(p) {
      remove(p, 'vents', 'VT-103');
      find(p, 'equipment', 'P-101').lototoOverrides = { noVent: [override('L-101', 'Vent via V-101')] };
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'], warnings: [],
        errors: [
          { code: 'E_NO_VENT', refs: PUMP_SECTION },
          { code: 'E_OVERRIDE_SECTION_INVALID', refs: ['P-101'], section: 'L-101' },
        ],
      },
    },
  },
  {
    id: 'M22', description: 'discharge drain DR-103 missing; DR-101 behind NRV-101 does not count', target: 'P-101',
    apply(p) { remove(p, 'drains', 'DR-103'); },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'], warnings: [],
        errors: [{ code: 'E_NO_DRAIN', refs: DISCHARGE_SECTION }],
      },
    },
  },
  {
    id: 'M23', description: 'duplicate tag (case and spaces ignored)', target: 'P-101',
    apply(p) { find(p, 'valves', 'HV-103').tag = ' hv-101'; },
    expect: { refused: ['E_DUPLICATE_TAG'] },
  },
  {
    id: 'M24', description: 'drain attached to a valve', target: 'P-101',
    apply(p) { find(p, 'drains', 'DR-101').attachedTo = 'HV-101'; },
    expect: { refused: ['E_ATTACHMENT_TARGET_INVALID'] },
  },
  {
    id: 'M25', description: 'line connects a node to itself', target: 'P-101',
    apply(p) { p.lines.push(line('L-199', 'P-101', 'P-101')); },
    expect: { refused: ['E_LINE_SELF_LOOP'] },
  },
  {
    id: 'M26', description: 'equipment refers to an unknown drawing', target: 'P-101',
    apply(p) { find(p, 'equipment', 'P-101').drawing = 'PID-999'; },
    expect: { refused: ['E_UNKNOWN_DRAWING'] },
  },
  {
    id: 'M27', description: 'energy source feeds a manual valve', target: 'P-101',
    apply(p) { find(p, 'energySources', 'ES-101').feeds.push('HV-101'); },
    expect: { refused: ['E_ENERGY_FEED_INVALID'] },
  },
  {
    id: 'M28', description: 'line ends on a drain (attachment, not a node)', target: 'P-101',
    apply(p) { p.lines.push(line('L-199', 'DR-101', 'P-101')); },
    expect: { refused: ['E_LINE_ENDPOINT_NOT_A_NODE'] },
  },
  {
    id: 'M29', description: 'drain/vent override refers to an unknown section', target: 'P-101',
    apply(p) {
      find(p, 'equipment', 'P-101').lototoOverrides = { noVent: [override('L-999', 'Vent via flange')] };
    },
    expect: { refused: ['E_OVERRIDE_SECTION_UNKNOWN'] },
  },
  {
    id: 'M30', description: 'PSV-101 on V-101 discharges to the flare header without outlet isolation', target: 'V-101',
    apply(p) { addReliefValve(p, { outletValve: false }); },
    expect: {
      isolation: {
        ok: false, points: ['HV-100', 'HV-101'], warnings: [],
        errors: [
          { code: 'E_NO_DRAIN', refs: ['L-122'] },
          { code: 'E_NO_VENT', refs: ['L-122'] },
          { code: 'E_PSV_OUTLET_NOT_ISOLATED', refs: ['PSV-101'], path: ['V-101', 'PSV-101', 'FL-01'] },
        ],
      },
    },
  },
  {
    id: 'M30b', description: 'PSV-101 outlet isolated by HV-108, outlet spool with own drain and vent', target: 'V-101',
    apply(p) { addReliefValve(p, { outletValve: true, outletDrainVent: true }); },
    expect: {
      isolation: {
        ok: true, points: ['HV-100', 'HV-101', 'HV-108'], errors: [], warnings: [],
        sections: [['L-101', 'L-102', 'L-121', 'V-101'], ['L-122']],
      },
    },
  },
  {
    id: 'M30c', description: 'PSV-101 outlet isolated, but outlet spool has no drain or vent (PSV splits)', target: 'V-101',
    apply(p) { addReliefValve(p, { outletValve: true, outletDrainVent: false }); },
    expect: {
      isolation: {
        ok: false, points: ['HV-100', 'HV-101', 'HV-108'], warnings: [],
        errors: [{ code: 'E_NO_DRAIN', refs: ['L-122'] }, { code: 'E_NO_VENT', refs: ['L-122'] }],
      },
    },
  },
  {
    id: 'M31', description: 'HV-102 on-off FC, VT-101 removed: FC splits, VT-102 does not count', target: 'P-101',
    apply(p) { actuatedHv102WithoutDischargeVent(p, 'on-off', 'FC'); },
    expect: { isolation: DISCHARGE_VENT_ERROR },
  },
  {
    id: 'M31b', description: 'HV-102 on-off FO with registered actuator air, VT-101 removed: does not split, VT-102 counts', target: 'P-101',
    apply(p) { actuatedHv102WithoutDischargeVent(p, 'on-off', 'FO'); },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-103', 'HV-104', 'HV-105'], errors: [],
        warnings: [{ code: 'W_OTHER_EQUIPMENT_IN_ENVELOPE', refs: ['E-101'] }],
        sections: [E101_CW_SECTION, ['E-101#process', 'HV-102', 'L-105', 'L-106', 'L-107'], PUMP_SECTION],
        energySources: ['ES-101', 'ES-IA-102'],
        failOpenValves: [{ ref: 'HV-102', energySources: ['ES-IA-102'] }],
      },
    },
  },
  {
    id: 'M31f', description: 'HV-102 on-off FO without registered actuator energy, VT-101 removed: splits', target: 'P-101',
    apply(p) { actuatedHv102WithoutDischargeVent(p, 'on-off', 'FO', { withoutActuatorEnergy: true }); },
    expect: {
      isolation: {
        ...DISCHARGE_VENT_ERROR,
        infos: [{ code: 'I_FAIL_OPEN_NOT_CREDITED', refs: ['HV-102'] }],
        failOpenValves: [],
      },
    },
  },
  {
    id: 'M31c', description: 'HV-102 on-off FL, VT-101 removed: FL splits (position unknown)', target: 'P-101',
    apply(p) { actuatedHv102WithoutDischargeVent(p, 'on-off', 'FL'); },
    expect: { isolation: DISCHARGE_VENT_ERROR },
  },
  {
    id: 'M31d', description: 'HV-102 on-off without fail position, VT-101 removed: unknown splits', target: 'P-101',
    apply(p) { actuatedHv102WithoutDischargeVent(p, 'on-off', undefined); },
    expect: { isolation: DISCHARGE_VENT_ERROR },
  },
  {
    id: 'M31e', description: 'HV-102 control valve FO, VT-101 removed: FO does not split', target: 'P-101',
    apply(p) { actuatedHv102WithoutDischargeVent(p, 'control', 'FO'); },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-103', 'HV-104', 'HV-105'], errors: [],
        warnings: [{ code: 'W_OTHER_EQUIPMENT_IN_ENVELOPE', refs: ['E-101'] }],
      },
    },
  },
  {
    id: 'M32', description: 'DR-104 and VT-104 missing: process side drain/vent do not count for cooling water side', target: 'E-101',
    apply(p) {
      remove(p, 'drains', 'DR-104');
      remove(p, 'vents', 'VT-104');
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-102', 'HV-103', 'HV-104', 'HV-105'], warnings: [],
        errors: [{ code: 'E_NO_DRAIN', refs: E101_CW_SECTION }, { code: 'E_NO_VENT', refs: E101_CW_SECTION }],
      },
    },
  },
  {
    id: 'M32b', description: 'as M32, cooling water side overridden (by side and by line)', target: 'E-101',
    apply(p) {
      VARIANT_BY_ID.M32.apply(p);
      find(p, 'equipment', 'E-101').lototoOverrides = {
        noDrain: [override('E-101', 'Drain via loosened channel head flange', 'cooling-water')],
        noVent: [override('L-111', 'Vent via TI pocket connection')],
      };
    },
    expect: {
      isolation: {
        ok: true, points: ['HV-102', 'HV-103', 'HV-104', 'HV-105'], errors: [],
        warnings: [
          { code: 'W_NO_DRAIN_OVERRIDDEN', refs: E101_CW_SECTION },
          { code: 'W_NO_VENT_OVERRIDDEN', refs: E101_CW_SECTION },
        ],
      },
    },
  },
  {
    id: 'M33', description: 'line to E-101 does not name a side', target: 'E-101',
    apply(p) { delete find(p, 'lines', 'L-110').toSide; },
    expect: { refused: ['E_SIDE_REQUIRED'] },
  },
  {
    id: 'M34', description: 'drain on E-101 names an unknown side', target: 'E-101',
    apply(p) { find(p, 'drains', 'DR-104').side = 'shell'; },
    expect: { refused: ['E_SIDE_UNKNOWN'] },
  },
  {
    id: 'M35', description: 'side given for equipment without sides', target: 'P-101',
    apply(p) { find(p, 'drains', 'DR-101').side = 'process'; },
    expect: { refused: ['E_SIDE_NOT_APPLICABLE'] },
  },
  {
    id: 'M36', description: 'heat exchanger E-101 without defined sides is an error', target: 'E-101',
    apply: removeE101Sides,
    expect: {
      isolation: {
        ok: false, points: ['HV-102', 'HV-103', 'HV-104', 'HV-105'], warnings: [],
        errors: [{ code: 'E_SIDES_NOT_DEFINED', refs: ['E-101'] }],
        sections: [['E-101', 'L-106', 'L-107', 'L-110', 'L-111']],
      },
    },
  },
  {
    id: 'M36b', description: 'E-101 without sides also fails a LOTOTO whose envelope grows into it', target: 'P-101',
    apply(p) {
      removeE101Sides(p);
      find(p, 'valves', 'HV-102').type = 'check';
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-103', 'HV-104', 'HV-105'],
        errors: [{ code: 'E_SIDES_NOT_DEFINED', refs: ['E-101'] }],
        warnings: [{ code: 'W_OTHER_EQUIPMENT_IN_ENVELOPE', refs: ['E-101'] }],
      },
    },
  },
  {
    id: 'M37', description: 'override on E-101 without side', target: 'E-101',
    apply(p) {
      find(p, 'equipment', 'E-101').lototoOverrides = { noVent: [override('E-101', 'Vent via flange')] };
    },
    expect: { refused: ['E_SIDE_REQUIRED'] },
  },
  {
    id: 'M38', description: 'pump casing vent VT-103 replaced by an open end to atmosphere: counts as vent', target: 'P-101',
    apply(p) {
      remove(p, 'vents', 'VT-103');
      p.terminals.push(terminal('ATM-02', 'atmosphere', 'Casing vent pipe, open end'));
      p.lines.push(line('L-199', 'P-101', 'ATM-02'));
    },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [{ code: 'W_OPEN_TO_ATMOSPHERE', refs: ['ATM-02'], path: ['P-101', 'ATM-02'] }],
        sections: [['L-103', 'L-104', 'L-199', 'P-101'], DISCHARGE_SECTION],
      },
    },
  },
  {
    id: 'M38b', description: 'PSV-101 tail pipe to atmosphere: open end is the vent, a drain is still required', target: 'V-101',
    apply(p) { addReliefValve(p, { toAtmosphere: true }); },
    expect: {
      isolation: {
        ok: false, points: ['HV-100', 'HV-101'],
        errors: [{ code: 'E_NO_DRAIN', refs: ['L-122'] }],
        warnings: [{ code: 'W_OPEN_TO_ATMOSPHERE', refs: ['ATM-01'], path: ['V-101', 'PSV-101', 'ATM-01'] }],
      },
    },
  },
  {
    id: 'M38c', description: 'as M38b with a drain override for the tail pipe', target: 'V-101',
    apply(p) {
      addReliefValve(p, { toAtmosphere: true });
      find(p, 'equipment', 'V-101').lototoOverrides = { noDrain: [override('L-122', 'Tail pipe self-draining, weep hole at low point')] };
    },
    expect: {
      isolation: {
        ok: true, points: ['HV-100', 'HV-101'], errors: [],
        warnings: [{ code: 'W_NO_DRAIN_OVERRIDDEN', refs: ['L-122'] }],
      },
    },
  },
  {
    id: 'M39', description: 'electric heater is explicitly single-sided: no sides needed', target: 'H-201',
    apply(p) { addElectricHeater(p, { withEnergySource: true }); },
    expect: {
      isolation: {
        ok: true, points: ['HV-201', 'HV-202'], errors: [], warnings: [],
        energySources: ['ES-201'],
        sections: [['H-201', 'L-202', 'L-203']],
      },
    },
  },
  {
    id: 'M40', description: 'drain to closed header in a section whose vent goes to flare: no vent to atmosphere', target: 'P-101',
    apply(p) {
      find(p, 'drains', 'DR-101').destination = 'closed-drain';
      find(p, 'vents', 'VT-103').destination = 'flare';
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'],
        errors: [{ code: 'E_NO_ATMOSPHERIC_VENT', refs: PUMP_SECTION }],
        warnings: [
          { code: 'W_BACKFLOW_FROM_HEADER', refs: ['DR-101'] },
          { code: 'W_BACKFLOW_FROM_HEADER', refs: ['VT-103'] },
        ],
      },
    },
  },
  {
    id: 'M40b', description: 'drain to closed header, vent replaced by an open end to atmosphere: allowed', target: 'P-101',
    apply(p) {
      find(p, 'drains', 'DR-101').destination = 'closed-drain';
      VARIANT_BY_ID.M38.apply(p);
    },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [{ code: 'W_BACKFLOW_FROM_HEADER', refs: ['DR-101'] }],
      },
    },
  },
  {
    id: 'M40c', description: 'drain to closed header, vent replaced by an override: an override does not count', target: 'P-101',
    apply(p) {
      find(p, 'drains', 'DR-101').destination = 'closed-drain';
      remove(p, 'vents', 'VT-103');
      find(p, 'equipment', 'P-101').lototoOverrides = { noVent: [override('L-104', 'Vent via PI-101 connection')] };
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'],
        errors: [{ code: 'E_NO_ATMOSPHERIC_VENT', refs: PUMP_SECTION }],
        warnings: [{ code: 'W_NO_VENT_OVERRIDDEN', refs: PUMP_SECTION }],
      },
    },
  },
  {
    id: 'M41', description: 'drawing number derived from the file name and not checked: warning for the approver', target: 'P-101',
    apply(p) { find(p, 'drawings', DWG).numberFromFileName = true; },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [{ code: 'W_DRAWING_NUMBER_UNCHECKED', refs: [DWG] }],
      },
    },
  },
  {
    id: 'M39b', description: 'electric heater without energy source', target: 'H-201',
    apply(p) { addElectricHeater(p, { withEnergySource: false }); },
    expect: {
      isolation: {
        ok: false, points: ['HV-201', 'HV-202'], warnings: [],
        errors: [{ code: 'E_NO_ENERGY_SOURCE', refs: ['H-201'] }],
      },
    },
  },
  {
    id: 'M42', description: 'untagged junction in the discharge line: warning with its location', target: 'P-101',
    apply(p) { splitDischargeLine(p, { tag: undefined }); },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [{ code: 'W_UNTAGGED_JUNCTION', refs: ['T-001'], params: { lines: ['L-105', 'L-113'], between: ['HV-102', 'NRV-101'] } }],
        absent: ['W_UNTAGGED_LINE'],
      },
    },
  },
  {
    id: 'M42b', description: 'tagged junction in the discharge line: no warning', target: 'P-101',
    apply(p) { splitDischargeLine(p, { tag: 'TP-105' }); },
    expect: {
      isolation: { ok: true, points: ['HV-101', 'HV-102'], errors: [], warnings: [], absent: ['W_UNTAGGED_JUNCTION', 'W_UNTAGGED_LINE'] },
    },
  },
  {
    id: 'M42c', description: 'untagged line inside the envelope: warning with both ends', target: 'P-101',
    apply(p) { delete find(p, 'lines', 'L-104').tag; },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [{ code: 'W_UNTAGGED_LINE', refs: ['L-104'], params: { between: ['P-101', 'NRV-101'] } }],
      },
    },
  },
  {
    id: 'M42d', description: 'untagged line outside the envelope: no warning on this LOTOTO', target: 'P-101',
    apply(p) { find(p, 'lines', 'L-110').tag = ' '; },
    expect: {
      isolation: { ok: true, points: ['HV-101', 'HV-102'], errors: [], warnings: [], absent: ['W_UNTAGGED_LINE'] },
    },
  },
  // ---------- Untagged items and data derived by a DEXPI import (CLAUDE.md step 7) ----------
  {
    id: 'M43', description: 'isolation valve without tag: error, with where it sits', target: 'P-101',
    apply(p) { delete find(p, 'valves', 'HV-101').tag; },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'], warnings: [],
        errors: [{ code: 'E_UNTAGGED_ISOLATION_POINT', refs: ['HV-101'], params: { lines: ['L-102', 'L-103'], between: ['P-101', 'V-101'] } }],
      },
    },
  },
  {
    id: 'M43b', description: 'isolation valve without tag, with its DEXPI number on the line: error naming that number', target: 'P-101',
    apply(p) {
      const hv101 = find(p, 'valves', 'HV-101');
      delete hv101.tag;
      hv101.sourceNumber = 'C5';
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'], warnings: [],
        errors: [{ code: 'E_UNTAGGED_ISOLATION_POINT_NUMBERED', refs: ['HV-101'], params: { lines: ['L-102', 'L-103'], between: ['P-101', 'V-101'], number: 'C5' } }],
      },
    },
  },
  {
    id: 'M43c', description: 'untagged blind as isolation point: error like a valve', target: 'P-101',
    apply(p) {
      find(p, 'lines', 'L-105').to = 'SB-1';
      p.blinds.push({ id: 'SB-1', type: 'spectacle', drawing: DWG });
      p.lines.push(line('L-120', 'SB-1', 'HV-102'));
    },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'SB-1'],
        errors: [{ code: 'E_UNTAGGED_ISOLATION_POINT', refs: ['SB-1'], params: { lines: ['L-105', 'L-120'], between: ['HV-102', 'NRV-101'] } }],
      },
    },
  },
  {
    id: 'M43d', description: 'untagged check valve inside the envelope: warning with where it sits, LOTOTO usable', target: 'P-101',
    apply(p) { delete find(p, 'valves', 'NRV-101').tag; },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [{ code: 'W_UNTAGGED_ITEM', refs: ['NRV-101'], params: { lines: ['L-104', 'L-105'], between: ['HV-102', 'P-101'] } }],
      },
    },
  },
  {
    id: 'M43e', description: 'untagged target equipment: error', target: 'P-101',
    apply(p) { delete find(p, 'equipment', 'P-101').tag; },
    expect: {
      isolation: {
        ok: false, points: ['HV-101', 'HV-102'],
        errors: [{ code: 'E_UNTAGGED_TARGET', refs: ['P-101'], params: { lines: ['L-103', 'L-104'], between: ['HV-101', 'NRV-101'] } }],
      },
    },
  },
  {
    id: 'M43f', description: 'untagged valve outside the envelope: nothing on this LOTOTO', target: 'P-101',
    apply(p) { delete find(p, 'valves', 'HV-105').tag; },
    expect: { isolation: { ok: true, points: ['HV-101', 'HV-102'], errors: [], warnings: [], absent: ['E_UNTAGGED_ISOLATION_POINT', 'E_UNTAGGED_ISOLATION_POINT_NUMBERED', 'E_UNTAGGED_TARGET', 'W_UNTAGGED_ITEM'] } },
  },
  {
    id: 'M44', description: 'open end from an import with unknown connection: structure error, blocks every LOTOTO', target: 'V-101',
    apply(p) { find(p, 'terminals', 'BL-CWR').kind = 'unknown'; },
    expect: { refused: ['E_TERMINAL_KIND_UNKNOWN'] },
  },
  {
    id: 'M45', description: 'isolation valve with a type derived from DEXPI: warning to confirm on site, per valve', target: 'P-101',
    apply(p) {
      for (const id of ['HV-101', 'HV-102']) Object.assign(find(p, 'valves', id), { typeFromDexpi: true, sourceType: 'BallValve' });
    },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [
          { code: 'W_VALVE_TYPE_FROM_DEXPI', refs: ['HV-101'], params: { type: 'manual', sourceType: 'BallValve' } },
          { code: 'W_VALVE_TYPE_FROM_DEXPI', refs: ['HV-102'], params: { type: 'manual', sourceType: 'BallValve' } },
        ],
      },
    },
  },
  {
    id: 'M45b', description: 'derived type on a valve that is not an isolation point: no confirmation asked', target: 'P-101',
    apply(p) { Object.assign(find(p, 'valves', 'NRV-101'), { typeFromDexpi: true, sourceType: 'SwingCheckValve' }); },
    expect: { isolation: { ok: true, points: ['HV-101', 'HV-102'], errors: [], warnings: [], absent: ['W_VALVE_TYPE_FROM_DEXPI'] } },
  },
  {
    id: 'M46', description: 'equipment of a DEXPI class without a matching type: warning to check its energy sources', target: 'P-101',
    apply(p) { Object.assign(find(p, 'equipment', 'P-101'), { type: 'other', sourceType: 'Centrifuge' }); },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [{ code: 'W_EQUIPMENT_TYPE_FROM_DEXPI', refs: ['P-101'], params: { sourceType: 'Centrifuge' } }],
      },
    },
  },
  {
    id: 'M46b', description: 'equipment entered as other by hand (no DEXPI class): no warning', target: 'P-101',
    apply(p) { find(p, 'equipment', 'P-101').type = 'other'; },
    expect: { isolation: { ok: true, points: ['HV-101', 'HV-102'], errors: [], warnings: [], absent: ['W_EQUIPMENT_TYPE_FROM_DEXPI'] } },
  },
  {
    id: 'M47', description: 'instrument that DEXPI put on a valve, placed on its line by the import: warning to check on site on which side it sits', target: 'P-101',
    apply(p) { find(p, 'instruments', 'PI-101').placedFromDexpi = { from: 'NRV-101', sourceType: 'SwingCheckValve' }; },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [{ code: 'W_INSTRUMENT_MOVED_FROM_DEXPI', refs: ['PI-101'], params: { from: 'NRV-101', line: 'L-104' } }],
      },
    },
  },
  {
    id: 'M47b', description: 'moved instrument outside the envelope (behind an isolation point): not part of this LOTOTO, no warning', target: 'V-101',
    apply(p) { find(p, 'instruments', 'PI-101').placedFromDexpi = { from: 'NRV-101', sourceType: 'SwingCheckValve' }; },
    expect: { isolation: { ok: true, points: ['HV-100', 'HV-101'], errors: [], warnings: [], absent: ['W_INSTRUMENT_MOVED_FROM_DEXPI'] } },
  },
  {
    id: 'M47c', description: 'instrument whose DEXPI measuring point was a segment with a valve in it: marked as moved, same warning', target: 'P-101',
    apply(p) { find(p, 'instruments', 'PI-101').placedFromDexpi = { from: 'NRV-101', sourceType: 'PipingNetworkSegment' }; },
    expect: {
      isolation: {
        ok: true, points: ['HV-101', 'HV-102'], errors: [],
        warnings: [{ code: 'W_INSTRUMENT_MOVED_FROM_DEXPI', refs: ['PI-101'], params: { from: 'NRV-101', line: 'L-104' } }],
      },
    },
  },
  {
    id: 'M48', description: 'open end from a DEXPI 2.0 connection of an unknown class (e.g. a hose coupling): structure error, blocks every LOTOTO', target: 'V-101',
    apply(p) { Object.assign(find(p, 'terminals', 'BL-CWR'), { kind: 'unknown', sourceType: 'HoseCoupling' }); },
    expect: { refused: ['E_TERMINAL_KIND_UNKNOWN'] },
  },
];

export const VARIANT_BY_ID = Object.fromEntries(VARIANTS.map((v) => [v.id, v]));

// ---------- Drawing file variants (CLAUDE.md "Tekeningbestand") ----------
// Checked when a LOTOTO is generated (src/core/drawing-file.js), not by validateProject.
// expect.refused  error codes with which every LOTOTO is refused;
// expect.infos    info codes the LOTOTO carries (and then it stays usable).

const PDF_BYTES = new TextEncoder().encode('%PDF-1.4\n% LOTOTO test drawing\n%%EOF\n');
const PNG_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const PDF_SHA256 = await sha256HexBytes(PDF_BYTES);

export const TEST_DRAWING_FILE = Object.freeze({
  name: 'PID-101-001.pdf', mediaType: 'application/pdf', size: PDF_BYTES.length, sha256: PDF_SHA256,
  data: bytesToBase64(PDF_BYTES),
});

function attachFile(p, changes = {}) {
  const file = { ...TEST_DRAWING_FILE, ...changes };
  for (const [key, value] of Object.entries(changes)) if (value === undefined) delete file[key];
  find(p, 'drawings', DWG).file = file;
}

export const DRAWING_FILE_VARIANTS = [
  {
    id: 'F1', description: 'embedded PDF that matches its hash, size and type', target: 'P-101',
    apply(p) { attachFile(p); },
    expect: { infos: [] },
  },
  {
    id: 'F2', description: 'file recorded without embedded copy: usable, stated as info', target: 'P-101',
    apply(p) { attachFile(p, { data: undefined }); },
    expect: { infos: ['I_DRAWING_FILE_NOT_INCLUDED'] },
  },
  {
    id: 'F3', description: 'embedded content changed after hashing', target: 'P-101',
    apply(p) { attachFile(p, { data: bytesToBase64(new TextEncoder().encode('%PDF-1.4\n% another drawing\n%%EOF\n')) }); },
    expect: { refused: ['E_DRAWING_FILE_MISMATCH'] },
  },
  {
    id: 'F4', description: 'recorded size differs from the embedded content', target: 'P-101',
    apply(p) { attachFile(p, { size: PDF_BYTES.length + 1 }); },
    expect: { refused: ['E_DRAWING_FILE_MISMATCH'] },
  },
  {
    id: 'F5', description: 'recorded as PNG, content is a PDF', target: 'P-101',
    apply(p) { attachFile(p, { mediaType: 'image/png' }); },
    expect: { refused: ['E_DRAWING_FILE_MISMATCH'] },
  },
  {
    id: 'F6', description: 'embedded content is not valid base64', target: 'P-101',
    apply(p) { attachFile(p, { data: 'not base64!' }); },
    expect: { refused: ['E_DRAWING_FILE_DATA_INVALID'] },
  },
  {
    id: 'F7', description: 'embedded content of an unknown type (plain text) with matching size', target: 'E-101',
    apply(p) {
      const text = new TextEncoder().encode('just text');
      attachFile(p, { data: bytesToBase64(text), size: text.length });
    },
    expect: { refused: ['E_DRAWING_FILE_MISMATCH'] },
  },
  {
    id: 'F8', description: 'a mismatching file blocks the LOTOTO of every equipment, also of V-101', target: 'V-101',
    apply(p) {
      attachFile(p, { data: bytesToBase64(PNG_BYTES), size: PNG_BYTES.length, mediaType: 'image/png' });
    },
    expect: { refused: ['E_DRAWING_FILE_MISMATCH'] },
  },
];
