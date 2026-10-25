// Live check panel: project validation and the completeness meter, updated on every change.
import { completeness } from '../core/completeness.js';
import { formatIssue } from '../core/lototo-render.js';
import { validateProject } from '../core/validate.js';
import { h } from './dom.js';

export function renderChecks({ project, schema, t, labels }) {
  const issues = validateProject(project, schema);
  const count = (severity) => issues.filter((i) => i.severity === severity).length;
  const layers = completeness(project);

  return h('aside', { class: 'checks' },
    h('h2', {}, t('ui.checks')),
    h('p', { class: count('error') > 0 ? 'summary bad' : 'summary ok' },
      t('ui.checks.summary', { errors: count('error'), warnings: count('warning') })),
    issues.length === 0
      ? h('p', { class: 'muted' }, t('ui.checks.none'))
      : h('ul', { class: 'issues' }, issues.map((issue) => {
        const { severity, message } = formatIssue(issue, { labels }, t);
        return h('li', { class: `issue ${issue.severity}` }, h('strong', {}, severity), ' ', message);
      })),
    h('h2', {}, t('ui.completeness')),
    h('ul', { class: 'layers' }, layers.layers.map((l) => h('li', { class: l.present ? 'present' : 'missing' },
      `${l.present ? '✓' : '✗'} ${t(`term.layer.${l.id}`)} — ${t(l.present ? 'ui.layer.present' : 'ui.layer.missing')}`))),
    h('p', {}, t('ui.canLototo', { value: t(layers.canGenerateLototo ? 'ui.yes' : 'ui.no') })));
}
