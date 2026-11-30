// Where a finding can be put right directly: the drawing field on the Documents screen, adding a
// P&ID, or one field of an item (its tag, the connection of an open end, the side of a line, the
// type of equipment). Pure (no DOM), so it is tested in Node; without a collection the app looks
// the item up. Findings without a direct fix are solved in the tag register (Controleren ›
// Details / bewerken).

const DRAWING_DATE_FIELDS = new Set(['revisionDate', 'asBuiltVerifiedOn']);
// Side fields of a line or attachment, which the form can focus.
const SIDE_FIELDS = new Set(['fromSide', 'toSide', 'side']);

export function fixFor(issue) {
  switch (issue.code) {
    case 'E_NO_PID':
      return { kind: 'addPid' };
    case 'E_PID_METADATA_INCOMPLETE':
      return { kind: 'fillIn', drawing: issue.refs[0], field: issue.params.field };
    case 'E_INVALID_DATE':
      return DRAWING_DATE_FIELDS.has(issue.params?.field) ? { kind: 'fillIn', drawing: issue.refs[0], field: issue.params.field } : null;
    case 'W_DRAWING_NUMBER_UNCHECKED':
      return { kind: 'checkNumber', drawing: issue.refs[0], field: 'number' };
    case 'E_DRAWING_FILE_MISMATCH':
    case 'E_DRAWING_FILE_DATA_INVALID':
      return { kind: 'replaceFile', drawing: issue.refs[0] };
    case 'W_UNTAGGED_JUNCTION':
      return { kind: 'addTag', collection: 'junctions', item: issue.refs[0] };
    case 'W_UNTAGGED_LINE':
      return { kind: 'addTag', collection: 'lines', item: issue.refs[0] };
    case 'W_UNTAGGED_ITEM':
    case 'E_UNTAGGED_ISOLATION_POINT':
    case 'E_UNTAGGED_ISOLATION_POINT_NUMBERED':
      return { kind: 'addTag', item: issue.refs[0] };
    case 'E_UNTAGGED_TARGET':
      return { kind: 'addTag', collection: 'equipment', item: issue.refs[0] };
    case 'E_TERMINAL_KIND_UNKNOWN':
      return { kind: 'chooseConnection', collection: 'terminals', item: issue.refs[0], field: 'kind' };
    case 'E_SIDE_REQUIRED':
    case 'E_SIDE_UNKNOWN':
      return SIDE_FIELDS.has(issue.params?.field) ? { kind: 'chooseSide', item: issue.refs[0], field: issue.params.field } : null;
    case 'W_INSTRUMENT_MOVED_FROM_DEXPI':
      return { kind: 'checkPlacement', collection: 'instruments', item: issue.refs[0], field: 'attachedTo' };
    case 'W_EQUIPMENT_TYPE_FROM_DEXPI':
      return { kind: 'chooseType', collection: 'equipment', item: issue.refs[0], field: 'type' };
    default:
      return null;
  }
}
