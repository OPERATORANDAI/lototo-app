// Completeness meter: which documentation layers a project contains, derived from the data
// itself (never from a flag that could disagree with it). See CLAUDE.md "Invoer — lagenmodel".
import { hasPidData, itemsOf } from './model.js';

export const LAYERS = Object.freeze(['pid', 'hmb', 'hazop', 'alarms', 'interlocks', 'sfc']);

// Layers each output actually uses in this version. Every output states the other layers
// as "not included", also when they are present.
export const LAYERS_USED = Object.freeze({
  lototo: Object.freeze(['pid']),
});

// What each layer is needed for, shown as labels on the document cards (CLAUDE.md "Interface"):
// the P&ID is required for a LOTOTO; a SOP needs an SFC or a P&ID; the rest enriches the output.
export const LAYER_ROLES = Object.freeze({
  pid: Object.freeze(['requiredForLototo', 'baseForSop']),
  hmb: Object.freeze(['enriches']),
  hazop: Object.freeze(['enriches']),
  alarms: Object.freeze(['enriches']),
  interlocks: Object.freeze(['enriches']),
  sfc: Object.freeze(['baseForSop']),
});

export function completeness(project) {
  const present = {
    pid: hasPidData(project),
    hmb: itemsOf(project, 'lines').some((l) => l.hmb && Object.keys(l.hmb).length > 0),
    // Not yet part of the data model (outside the MVP), so never present.
    hazop: false,
    alarms: false,
    interlocks: false,
    sfc: false,
  };
  return {
    layers: LAYERS.map((id) => ({ id, present: present[id] })),
    present: LAYERS.filter((id) => present[id]),
    missing: LAYERS.filter((id) => !present[id]),
    canGenerateLototo: present.pid,
    canGenerateSop: present.pid || present.sfc,
  };
}

export function layersNotIncluded(project, output) {
  const used = LAYERS_USED[output];
  if (!used) throw new Error(`Unknown output: ${output}`);
  return completeness(project).layers.filter((layer) => !used.includes(layer.id));
}
