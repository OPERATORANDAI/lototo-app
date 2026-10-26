// Findings for the Check step (CLAUDE.md "Interface"): what validation says about the project as
// a whole, and per equipment whether a LOTOTO can be made and what the approver will have to tick
// off. Uses the same isolation algorithm as the LOTOTO itself, so the two can never disagree.
import { generateIsolation } from './isolation.js';
import { ERROR, INFO, WARNING, hasErrors, sortIssues } from './issues.js';
import { itemsOf } from './model.js';
import { compareStrings } from './order.js';
import { validateProject } from './validate.js';

export function projectFindings(project, schema, { fileIssues = [] } = {}) {
  // Errors first; within a severity validation keeps its own order (missing drawing data in form
  // order) and file issues follow. Array.prototype.sort is stable.
  const rank = { [ERROR]: 0, [WARNING]: 1, [INFO]: 2 };
  const issues = [...validateProject(project, schema), ...sortIssues(fileIssues)]
    .sort((a, b) => rank[a.severity] - rank[b.severity]);
  const blocked = hasErrors(issues);
  // Project issues also appear in every isolation result; they are shown once, at project level.
  const key = (i) => JSON.stringify([i.code, i.refs, i.params ?? null]);
  const projectKeys = new Set(issues.map(key));

  const equipment = [...itemsOf(project, 'equipment')]
    .sort((a, b) => compareStrings(a.id, b.id))
    .map((item) => {
      const isolation = generateIsolation(project, item.id, schema);
      const own = isolation.issues.filter((i) => !projectKeys.has(key(i)));
      const of = (severity) => own.filter((i) => i.severity === severity);
      return {
        id: item.id,
        type: item.type,
        description: item.description ?? null,
        possible: !blocked && !isolation.refused && isolation.ok,
        blockedByProject: blocked,
        errors: of(ERROR),
        warnings: of(WARNING),
        infos: of(INFO),
        // Numbered like on the LOTOTO, so "section 2" means the same in both places.
        sections: (isolation.sections ?? []).map((s, i) => ({ number: i + 1, members: s.members })),
        // Preliminary outcome for choosing equipment in step 3; the LOTOTO itself is generated anew.
        preview: isolation.refused ? null : {
          envelope: isolation.envelope,
          isolationPoints: isolation.isolationPoints.map((p) => p.ref),
          energySources: isolation.energySources,
          additionalEquipment: isolation.additionalEquipment.map((e) => e.ref),
        },
      };
    });
  return { issues, blocked, equipment };
}
