// "Bevindingen" panel of step 2: problems with the drawing as a whole first, then per equipment
// whether a LOTOTO can be made and what the approver will have to tick off. Severities in
// operator words: Fout (blocks), Controleren (ticked off at approval), Ter info.
import { formatIssue } from '../core/lototo-render.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { fixFor } from './fixes.js';

const SEVERITY_ICON = { error: 'cross', warning: 'warning', info: 'info' };

export function renderFindings({ findings, t, labels, sideDescriptions, autoNumbered, onFix, onSelect }) {
  const line = (issue, context) => {
    const fix = fixFor(issue);
    return h('li', { class: `finding ${issue.severity}` },
      icon(SEVERITY_ICON[issue.severity], { size: 16 }),
      h('span', { class: 'finding-text' },
        h('strong', {}, `${t(`ui.severity.${issue.severity}`)}: `),
        formatIssue(issue, { labels, sideDescriptions, autoNumbered, ...context }, t).message),
      fix ? h('button', { type: 'button', class: 'link-button small', onclick: () => onFix(fix) }, t(`ui.fix.${fix.kind}`)) : null);
  };

  const project = findings.issues.length === 0
    ? h('div', { class: 'callout ok' }, icon('check'),
      h('div', {}, h('strong', {}, t('ui.findings.noErrors')), h('div', { class: 'small' }, t('ui.findings.noErrorsText'))))
    : h('div', { class: findings.blocked ? 'callout bad' : 'callout warn' },
      h('strong', {}, t(findings.blocked ? 'ui.findings.drawingErrors' : 'ui.findings.drawingNotes')),
      h('ul', { class: 'findings' }, findings.issues.map((issue) => line(issue, {}))));

  const equipment = h('section', { class: 'card equipment-findings' },
    h('h3', {}, t('ui.findings.perEquipment')),
    findings.equipment.length === 0
      ? h('p', { class: 'muted small' }, t('ui.findings.noEquipment'))
      : h('ul', { class: 'equipment-list' }, findings.equipment.map((e) => {
        const context = { sections: e.sections };
        const status = e.possible ? 'ok' : 'bad';
        return h('li', { class: 'equipment-item' },
          h('div', { class: 'equipment-head' },
            h('button', { type: 'button', class: 'link-button tag-button', onclick: () => onSelect('equipment', e.id) }, labels[e.id] ?? e.id),
            h('span', { class: 'muted small' }, [t(`term.equipmentType.${e.type}`), e.description].filter(Boolean).join(' · ')),
            h('span', { class: 'grow' }),
            h('span', { class: `status-text ${status}` }, t(e.possible ? 'ui.findings.possible' : 'ui.findings.notPossible'))),
          e.blockedByProject ? h('p', { class: 'small muted' }, t('ui.findings.blockedByProject')) : null,
          [...e.errors, ...e.warnings].length > 0
            ? h('ul', { class: 'findings' }, [...e.errors, ...e.warnings].map((issue) => line(issue, context)))
            : null,
          e.infos.length > 0
            ? h('details', { class: 'infos' },
              h('summary', {}, t('ui.findings.infos', { n: e.infos.length })),
              h('ul', { class: 'findings' }, e.infos.map((issue) => line(issue, context))))
            : null);
      })));

  return h('div', { class: 'findings-view' },
    project,
    equipment,
    h('p', { class: 'legend-text small' },
      h('strong', { class: 'sev-error' }, t('ui.severity.error')), ` ${t('ui.findings.legend.error')} · `,
      h('strong', { class: 'sev-warning' }, t('ui.severity.warning')), ` ${t('ui.findings.legend.warning')} · `,
      h('strong', { class: 'sev-info' }, t('ui.severity.info')), ` ${t('ui.findings.legend.info')}`));
}
