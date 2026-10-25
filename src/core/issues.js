// Issues are language-neutral: a code plus referenced ids and parameters.
// Text is produced later by the i18n layer; tags are inserted verbatim.
import { compareStrings } from './order.js';

export const ERROR = 'error';     // output unusable, cannot be approved
export const WARNING = 'warning'; // approver must explicitly acknowledge
export const INFO = 'info';

const SEVERITY_RANK = Object.freeze({ [ERROR]: 0, [WARNING]: 1, [INFO]: 2 });

export function issue(severity, code, refs = [], params) {
  if (!Object.hasOwn(SEVERITY_RANK, severity)) {
    throw new Error(`Unknown issue severity: ${severity}`);
  }
  const result = { severity, code, refs: [...refs] };
  if (params !== undefined) result.params = params;
  return result;
}

export function sortIssues(issues) {
  return [...issues].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      compareStrings(a.code, b.code) ||
      compareStrings(a.refs.join('\u0000'), b.refs.join('\u0000')) ||
      compareStrings(JSON.stringify(a.params ?? null), JSON.stringify(b.params ?? null)),
  );
}

export function hasErrors(issues) {
  return issues.some((i) => i.severity === ERROR);
}
