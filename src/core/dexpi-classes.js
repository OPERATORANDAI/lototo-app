// Which DEXPI classes the import recognises and what they become (CLAUDE.md step 7). Only class
// names from the DEXPI specification are recognised: 1.2 (information model), 1.3 / 1.4 and 2.0
// use partly different names, all are listed. A class that is not listed is never guessed: a
// piping item becomes kind 'unknown' (later a valve of type unknown: error), equipment becomes
// type 'other' with a warning. This table never decides an isolation point by itself: the valve
// rules (valve-rules.js) do, from the type it gives.

const freezeMap = (entries) => Object.freeze(new Map(entries));
const each = (names, value) => names.map((name) => [name, value]);

// Equipment class -> equipment type of the project schema.
export const EQUIPMENT_TYPES = freezeMap([
  ...each(['Vessel', 'PressureVessel', 'Silo', 'SpecialVessel'], 'vessel'),
  ...each(['Tank'], 'tank'),
  ...each(['ProcessColumn'], 'column'),
  ...each(['HeatExchanger', 'PlateHeatExchanger', 'TubularHeatExchanger', 'SpiralHeatExchanger',
    'ThinFilmEvaporator', 'ShellAndTubeHeatExchanger', 'PlateAndShellHeatExchanger'], 'heat-exchanger'),
  ...each(['ElectricHeater'], 'electric-heater'),
  ...each(['Filter', 'LiquidFilter', 'GasFilter'], 'filter'),
  ...each(['Pump', 'CentrifugalPump', 'RotaryPump', 'ReciprocatingPump', 'SpecialPump'], 'pump'),
  ...each(['Compressor', 'AxialCompressor', 'CentrifugalCompressor', 'ReciprocatingCompressor',
    'RotaryCompressor', 'SpecialCompressor', 'Blower', 'AxialBlower', 'CentrifugalBlower'], 'compressor'),
  ...each(['Fan', 'AxialFan', 'RadialFan'], 'fan'),
  ...each(['Agitator'], 'agitator'),
]);

// Drives and other rotating machines with their own energy: never an energy source by
// themselves (DEXPI has no breaker or MCC), so the import warns that the energy source and its
// isolation must be entered by hand.
export const DRIVE_CLASSES = Object.freeze(new Set([
  'Motor', 'AlternatingCurrentMotor', 'DirectCurrentMotor', 'CombustionEngine',
  'MotorAsComponent', 'AlternatingCurrentMotorAsComponent', 'DirectCurrentMotorAsComponent',
  'CombustionEngineAsComponent', 'Turbine', 'GasTurbine', 'SteamTurbine', 'TransmissionSystem',
  'GearBox', 'AgitatorRotor', 'HeatExchangerRotor', 'CoolingTowerRotor',
]));

// Parts inside a piece of equipment that carry no connections of their own. A Chamber becomes a
// side of its equipment (decision 5); the other parts are not imported (info).
export const CHAMBER_CLASS = 'Chamber';

// Every equipment class of the specification (1.2, 1.3 / 1.4, 2.0). Equipment of a class outside
// this list is reported as "not in the DEXPI specification".
export const SPECIFIED_EQUIPMENT_CLASSES = Object.freeze(new Set([
  ...EQUIPMENT_TYPES.keys(), ...DRIVE_CLASSES, CHAMBER_CLASS,
  'Nozzle', 'AccessNozzle', 'InstrumentNozzle', 'ProcessNozzle', 'AirCoolingSystem', 'AirEjector',
  'EjectorPump', 'Kneader', 'Mixer', 'RotaryMixer', 'StaticMixer', 'MixingElementAssembly',
  'ColumnPackingsArrangement', 'ColumnTraysArrangement', 'ColumnSection', 'TaggedColumnSection',
  'SubTaggedColumnSection', 'Displacer', 'Impeller', 'FilterUnit', 'TubeBundle', 'Mount',
  'Heater', 'Boiler', 'Furnace', 'SteamGenerator', 'Burner', 'WasteGasEmitter', 'Chimney', 'Flare',
  'StationaryTransportSystem', 'Conveyor', 'Lift', 'LoadingUnloadingSystem',
  'MobileTransportSystem', 'ForkliftTruck', 'RailWaggon', 'Ship', 'TransportableContainer', 'Truck',
  'PackagingSystem', 'Feeder', 'SprayNozzle', 'Screw', 'Extruder', 'RotatingExtruder',
  'ReciprocatingExtruder', 'Agglomerator', 'BriquettingRoller', 'RotatingPressureAgglomerator',
  'ReciprocatingPressureAgglomerator', 'PelletizerDisc', 'RotatingGrowthAgglomerator', 'Mill',
  'Crusher', 'CrusherElement', 'Grinder', 'GrindingElement', 'Centrifuge', 'FilteringCentrifugeDrum',
  'FilteringCentrifuge', 'SedimentalCentrifuge', 'SedimentalCentrifugeDrum', 'DryingChamber', 'Dryer',
  'ConvectionDryer', 'HeatedSurfaceDryer', 'Separator', 'ElectricalSeparator',
  'GravitationalSeparator', 'MechanicalSeparator', 'ScrubbingSeparator', 'CoolingTower',
  'DryCoolingTower', 'SprayCooler', 'WetCoolingTower', 'SieveElement', 'Sieve', 'RevolvingSieve',
  'StationarySieve', 'VibratingSieve', 'Weigher', 'BatchWeigher', 'ContinuousWeigher',
  'ElectricGenerator', 'AlternatingCurrentGenerator', 'DirectCurrentGenerator', 'EquipmentVent',
]));

// Valves with a closure member (1.3 / 2.0: OperatedValve and subclasses; 1.2: ShutOffValve and
// subclasses) -> body. Without an actuating system such a valve becomes 'manual', with one
// 'control' (decision of the user, 2026-10-26; see deriveValve).
export const VALVE_BODIES = freezeMap([
  ...each(['BallValve', 'AngleBallValve'], 'ball'),
  ...each(['GateValve'], 'gate'),
  ...each(['GlobeValve', 'AngleGlobeValve'], 'globe'),
  ...each(['ButterflyValve'], 'butterfly'),
  ...each(['PlugValve', 'AnglePlugValve'], 'plug'),
  ...each(['NeedleValve'], 'needle'),
  ...each(['OperatedValve', 'ShutOffValve', 'AngleValve', 'StraightwayValve'], 'other'),
]);

export const CHECK_VALVE_CLASSES = Object.freeze(new Set(['CheckValve', 'GlobeCheckValve', 'SwingCheckValve']));

export const SAFETY_VALVE_CLASSES = Object.freeze(new Set([
  'SafetyValveOrFitting', 'SpringLoadedGlobeSafetyValve', 'SpringLoadedAngleGlobeSafetyValve',
  'RuptureDisc', 'BreatherValve', 'VentilationDevice',
]));

export const BLIND_TYPES = freezeMap([
  ['BlindFlange', 'blind-flange'],
  ['LineBlind', 'spectacle'],
  ['PipeFlangeSpade', 'spade'],
]);

export const TEE_CLASSES = Object.freeze(new Set(['PipeTee']));

// In-line items that let the flow through and never isolate: they become part of the line.
// FlameArrestor is a SafetyValveOrFitting in DEXPI but lets the flow through freely; a
// PipeFlangeSpacer is the ring without a spade.
export const FITTING_CLASSES = Object.freeze(new Set([
  'PipeFitting', 'ClampedFlangeCoupling', 'Compensator', 'ConicalStrainer', 'Flange',
  'FlangedConnection', 'Funnel', 'Hose', 'IlluminatedSightGlass', 'InLineMixer', 'Penetration',
  'PipeCoupling', 'PipeFlangeSpacer', 'PipeReducer', 'RestrictionOrifice', 'OrificePlate',
  'Sensorwell', 'SightGlass', 'Silencer', 'SteamTrap', 'Strainer', 'VentLine', 'FlameArrestor',
  'InlineMeasuringElement', 'InlinePrimaryElement', 'ElectromagneticFlowMeter', 'FlowMeasuringElement',
  'FlowNozzle', 'MassFlowMeasuringElement', 'PositiveDisplacementFlowMeter', 'TurbineFlowMeter',
  'VariableAreaFlowMeter', 'VenturiTube', 'VolumeFlowMeasuringElement', 'FlowDetector',
  'VolumetricFlowDetector', 'PropertyBreak',
]));

export const OFF_PAGE_CLASSES = Object.freeze(new Set([
  'FlowInPipeOffPageConnector', 'FlowOutPipeOffPageConnector', 'PipeOffPageConnector',
  'FlowInPipeConnectorSymbol', 'FlowOutPipeConnectorSymbol', 'PipeConnectorSymbol',
]));

// FailAction literal (1.2, 1.3, 2.0) -> fail position. Anything else leaves the fail position
// unknown, which the valve rules treat as not credited.
export const FAIL_POSITIONS = freezeMap([
  ['FailClose', 'FC'],
  ['FailOpen', 'FO'],
  ['FailRetainPosition', 'FL'],
]);

// What a piping item is: { kind, ... }.
//   valve   { body }            closure member; type follows from the actuator (deriveValve)
//   check / safety / blind { blindType } / junction / fitting / terminal
//   unknown                     class not in the specification tables: never guessed
export function classifyPipingItem(dexpiClass) {
  if (VALVE_BODIES.has(dexpiClass)) return { kind: 'valve', body: VALVE_BODIES.get(dexpiClass) };
  if (CHECK_VALVE_CLASSES.has(dexpiClass)) return { kind: 'check' };
  if (SAFETY_VALVE_CLASSES.has(dexpiClass)) return { kind: 'safety' };
  if (BLIND_TYPES.has(dexpiClass)) return { kind: 'blind', blindType: BLIND_TYPES.get(dexpiClass) };
  if (TEE_CLASSES.has(dexpiClass)) return { kind: 'junction' };
  if (FITTING_CLASSES.has(dexpiClass)) return { kind: 'fitting' };
  if (OFF_PAGE_CLASSES.has(dexpiClass)) return { kind: 'terminal' };
  return { kind: 'unknown' };
}

// What a piece of equipment is: { kind: 'equipment', type } or { kind: 'drive' }. type is null
// for a class without a matching project type (imported as 'other', with a warning).
export function classifyEquipment(dexpiClass) {
  if (EQUIPMENT_TYPES.has(dexpiClass)) return { kind: 'equipment', type: EQUIPMENT_TYPES.get(dexpiClass) };
  if (DRIVE_CLASSES.has(dexpiClass)) return { kind: 'drive' };
  return { kind: 'equipment', type: null };
}

const ROTATING_TYPES = new Set(['pump', 'compressor', 'fan', 'agitator']);

// A part inside other equipment that moves with its own energy (e.g. an agitator or motor inside
// a vessel): the energy source of the owner must be checked by hand. An impeller or displacer is
// the moving part of its own pump or compressor and is covered by that equipment's type.
export function isDrivenPart(dexpiClass) {
  return DRIVE_CLASSES.has(dexpiClass) || ROTATING_TYPES.has(EQUIPMENT_TYPES.get(dexpiClass));
}

// Valve type derived from DEXPI (decision of the user, 2026-10-26): a valve with a closure member
// and no actuating system is 'manual'; with an actuating system it is 'control', with the fail
// position from FailAction. Check and safety valves keep their own type. The LOTOTO shows every
// isolation valve whose type was derived this way, to be confirmed on site per valve.
export function deriveValve(item) {
  if (item.kind === 'check') return { type: 'check' };
  if (item.kind === 'safety') return { type: 'safety' };
  if (item.kind === 'unknown') return { type: 'unknown' };
  if (item.kind !== 'valve') throw new Error(`Not a valve: ${item.kind}`);
  if (!item.actuator) return { type: 'manual', body: item.body };
  const failPosition = FAIL_POSITIONS.get(item.actuator.failAction ?? '');
  return failPosition ? { type: 'control', body: item.body, failPosition } : { type: 'control', body: item.body };
}
