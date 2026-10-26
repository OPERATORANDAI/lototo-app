// Where a finding can be put right directly: the drawing field on the Documents screen, adding a
// P&ID, or the tag of an untagged junction or line. Pure (no DOM), so it is tested in Node. Findings without a direct fix are
// solved in the tag register (Controleren › Details / bewerken).

const DRAWING_DATE_FIELDS = new Set(['revisionDate', 'asBuiltVerifiedOn']);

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
    default:
      return null;
  }
}
