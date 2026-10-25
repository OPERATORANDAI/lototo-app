// Catalogue of variants of examples/unit-101.json, each with its expected outcome.
// Every new safety rule gets a variant here (see CLAUDE.md).
//
// expect.refused    error codes with which validateProject refuses the project (step 2).
//                   Variants without it must pass validateProject without errors, so that
//                   they fail only on the isolation rule they are meant to exercise.
// expect.isolation  expected isolation result for `target`, asserted from step 3 on:
//                   ok, isolation points (tags), errors (exact), warnings (at least these).
//                   Section refs are the sorted ids of the lines and nodes in that section.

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
const line = (id, from, to) => ({ id, tag: id, from, to, drawing: DWG });
const junction = (id) => ({ id, tag: id, drawing: DWG });
const override = (section, method) => ({ section, method, ...SIGNED });

const PUMP_SECTION = ['L-103', 'L-104', 'P-101'];
const DISCHARGE_SECTION = ['L-105'];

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
    hv102.isolationOverride = { canIsolate: true, reason: 'Site procedure LOTO-07', ...SIGNED, ...overrideFields };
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
    warnings: [],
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
    warnings: [],
  },
  'E-101': {
    ok: true,
    points: ['HV-102', 'HV-103', 'HV-104', 'HV-105'],
    envelopeNodes: ['E-101'],
    envelopeLines: ['L-106', 'L-107', 'L-110', 'L-111'],
    sections: [['E-101', 'L-106', 'L-107', 'L-110', 'L-111']],
    drains: ['DR-102'],
    vents: ['VT-102'],
    instruments: [],
    energySources: [],
    errors: [],
    warnings: [],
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
      find(p, 'lines', 'L-106').to = 'J-2';
      p.lines.push(
        line('L-113', 'J-1', 'HV-102'),
        line('L-114', 'J-2', 'E-101'),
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
        infos: [{ code: 'I_VALVE_INSIDE_ENVELOPE', refs: ['HV-107'] }],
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
      find(p, 'equipment', 'P-101').lotoOverrides = {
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
      find(p, 'equipment', 'P-101').lotoOverrides = { noVent: [override('L-104', 'Vent via PI-101 connection')] };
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
      find(p, 'equipment', 'P-101').lotoOverrides = { noVent: [override('NRV-101', 'Vent via NRV-101')] };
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
      find(p, 'equipment', 'P-101').lotoOverrides = { noVent: [override('L-101', 'Vent via V-101')] };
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
      find(p, 'equipment', 'P-101').lotoOverrides = { noVent: [override('L-999', 'Vent via flange')] };
    },
    expect: { refused: ['E_OVERRIDE_SECTION_UNKNOWN'] },
  },
];

export const VARIANT_BY_ID = Object.fromEntries(VARIANTS.map((v) => [v.id, v]));
