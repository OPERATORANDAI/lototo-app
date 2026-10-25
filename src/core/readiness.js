// Status of each output on the Documents screen (CLAUDE.md "Interface"). LOTOTO is ready when the
// project passes validation (P&ID present with complete metadata, no structural error) and its
// drawing files check out; the blockers are the errors that say why not. Whether a LOTOTO for a
// particular equipment is usable is decided only when it is generated. SOP generation does not
// exist yet; its prerequisite is an SFC or a P&ID.
import { completeness } from './completeness.js';
import { ERROR, sortIssues } from './issues.js';
import { validateProject } from './validate.js';

export function outputReadiness(project, schema, { fileIssues = [] } = {}) {
  const blockers = [...validateProject(project, schema), ...fileIssues].filter((i) => i.severity === ERROR);
  return {
    lototo: { ready: blockers.length === 0, blockers: sortIssues(blockers) },
    sop: { available: false, prerequisitesMet: completeness(project).canGenerateSop },
  };
}
