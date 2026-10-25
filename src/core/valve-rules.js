// Single source of truth for whether a valve counts as an isolation point.
// See CLAUDE.md "Kleptypen". canIsolate is never stored in the project file.
//
// An override towards "not isolating" is always allowed (more conservative).
// An override towards "isolating" is only allowed where overrideToIsolating is true;
// structural validation refuses any other case before isolation logic runs.

const RULES = Object.freeze({
  manual: Object.freeze({ canIsolate: true, overrideToIsolating: false }),
  control: Object.freeze({ canIsolate: false, overrideToIsolating: false }),
  'on-off': Object.freeze({ canIsolate: false, overrideToIsolating: true }),
  check: Object.freeze({ canIsolate: false, overrideToIsolating: false }),
  safety: Object.freeze({ canIsolate: false, overrideToIsolating: false }),
  unknown: Object.freeze({ canIsolate: false, overrideToIsolating: false }),
});

export const VALVE_TYPES = Object.freeze(Object.keys(RULES));

// Valve types an energy source may feed (actuator energy).
export const ACTUATED_VALVE_TYPES = Object.freeze(['control', 'on-off', 'unknown']);

function ruleFor(type) {
  if (!Object.hasOwn(RULES, type)) throw new Error(`Unknown valve type: ${type}`);
  return RULES[type];
}

export function isOverrideAllowed(valve) {
  const override = valve.isolationOverride;
  if (!override || override.canIsolate === false) return true;
  return ruleFor(valve.type).overrideToIsolating;
}

// A non-isolating actuated valve that opens when its actuator energy is isolated.
export function isFailOpenActuated(valve) {
  return (valve.type === 'control' || valve.type === 'on-off') && !canIsolate(valve) && valve.failPosition === 'FO';
}

// Whether a valve inside the isolation envelope divides it into sections that each need their
// own drain and vent (CLAUDE.md decision 7). An isolating valve inside the envelope is closed
// during the LOTOTO. Of the non-isolating valves only a fail-open control or on-off valve with
// registered actuator energy does not split: isolating that energy opens it. FC, FL, none, an
// unknown fail position, or FO without registered actuator energy all split.
export function splitsSections(valve, hasActuatorEnergy = false) {
  return !(isFailOpenActuated(valve) && hasActuatorEnergy);
}

export function canIsolate(valve) {
  const rule = ruleFor(valve.type);
  const override = valve.isolationOverride;
  if (!override) return rule.canIsolate;
  if (override.canIsolate === false) return false;
  if (!rule.overrideToIsolating) {
    throw new Error(`Override to isolating is not allowed for ${valve.type} valve ${valve.id}`);
  }
  return true;
}
