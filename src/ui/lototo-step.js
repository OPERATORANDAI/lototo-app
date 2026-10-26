// Step 3 "LOTOTO maken" (CLAUDE.md "Interface"). First the equipment is chosen, in the schema or
// in the list, with the language of the LOTOTO and a preliminary outcome from the isolation
// algorithm; then the LOTOTO is shown as an A4 card, to print or to save as Markdown.
import { SUPPORTED_LANGUAGES } from '../i18n/i18n.js';
import { h } from './dom.js';
import { icon } from './icons.js';

export function renderChooseEquipment({ t, labels, findings, project, target, outputLanguage, making, schema, onTarget, onLanguage, onMake }) {
  const projectWarnings = findings.issues.filter((i) => i.severity === 'warning').length;
  const chosen = findings.equipment.find((e) => e.id === target) ?? null;
  const status = (e) => {
    if (!e.possible) {
      const n = e.errors.length;
      return h('span', { class: 'sev-error' }, t(n === 1 ? 'ui.lototo.errors.one' : 'ui.lototo.errors.other', { n }));
    }
    const n = projectWarnings + e.warnings.length;
    return t(n === 0 ? 'ui.lototo.toTick.none' : n === 1 ? 'ui.lototo.toTick.one' : 'ui.lototo.toTick.other', { n });
  };

  const left = h('section', { class: 'panel schema-panel', 'aria-labelledby': 'lototo-title' },
    h('div', { class: 'schema-head' },
      h('h1', { id: 'lototo-title' }, t('ui.step.lototo')),
      h('span', { class: 'muted small' }, t('ui.lototo.intro'))),
    h('div', { class: 'schema-area' }, schema),
    h('div', { class: 'legend' }, h('span', {}, t('ui.lototo.pickHint')),
      chosen?.preview ? [
        h('span', { class: 'legend-item' }, h('span', { class: 'swatch envelope' }), t('ui.diagram.legend.envelope')),
        h('span', { class: 'legend-item' }, h('span', { class: 'swatch point' }), t('ui.diagram.legend.point')),
      ] : null));

  const equipmentList = h('fieldset', { class: 'choice-list' },
    h('legend', {}, t('ui.lototo.equipment')),
    findings.equipment.length === 0 ? h('p', { class: 'muted' }, t('ui.findings.noEquipment')) : null,
    findings.equipment.map((e) => h('label', { class: e.id === target ? 'choice selected' : 'choice' },
      h('input', { type: 'radio', name: 'lototo-target', value: e.id, checked: e.id === target, onchange: () => onTarget(e.id) }),
      h('span', { class: 'choice-text' },
        h('span', {}, h('strong', {}, labels[e.id] ?? e.id), e.description ? ` · ${e.description}` : ''),
        h('span', { class: 'small muted' }, t(`term.equipmentType.${e.type}`), ' · ', status(e))))));

  const languages = h('fieldset', { class: 'choice-inline' },
    h('legend', {}, t('ui.lototo.language')),
    SUPPORTED_LANGUAGES.map((lang) => h('label', {},
      h('input', { type: 'radio', name: 'lototo-language', value: lang, checked: lang === outputLanguage, onchange: () => onLanguage(lang) }),
      t(`ui.languageName.${lang}`))));

  return h('main', { class: 'work lototo-choose' },
    left,
    h('aside', { class: 'side-panel choose-panel' },
      h('div', { class: 'scroll choose-scroll' }, equipmentList, languages, preview({ t, labels, chosen, project })),
      h('button', { type: 'button', class: 'make', disabled: !chosen || making, onclick: () => onMake(target) },
        making ? t('ui.lototo.making') : chosen ? t('ui.lototo.make', { target: labels[chosen.id] ?? chosen.id }) : t('ui.lototo.chooseFirst'))));
}

function preview({ t, labels, chosen, project }) {
  if (!chosen) return null;
  const name = (id) => labels[id] ?? id;
  if (!chosen.possible || !chosen.preview) {
    return h('div', { class: 'card preview bad' }, t('ui.lototo.preview.notPossible', { target: name(chosen.id) }));
  }
  const p = chosen.preview;
  const device = (id) => project.energySources?.find((s) => s.id === id)?.isolationDevice?.tag;
  const line = (label, value) => h('div', {}, h('span', { class: 'muted' }, label), ' ', value);
  const n = chosen.sections.length;
  return h('div', { class: 'card preview' },
    h('div', { class: 'strong' }, t('ui.lototo.preview', { target: name(chosen.id) })),
    line(t('ui.lototo.preview.isolate'), p.isolationPoints.map(name).join(', ') || t('ui.none')),
    line(t('ui.lototo.preview.switchOff'), p.energySources.map((id) => (device(id) ? `${name(id)} (${device(id)})` : name(id))).join(', ') || t('ui.none')),
    p.additionalEquipment.length > 0 ? line(t('ui.lototo.preview.additional'), h('strong', { class: 'sev-warning' }, p.additionalEquipment.map(name).join(', '))) : null,
    line(t('ui.lototo.preview.sections'), t(n === 1 ? 'ui.lototo.preview.sectionCount.one' : 'ui.lototo.preview.sectionCount.other', { n })),
    h('div', { class: 'small muted' }, t('ui.lototo.preview.highlight')));
}

export function renderLototoCardStep({ t, labels, doc, made, warnings, card, onPrint, onMarkdown, onOther, onToCheck }) {
  const status = doc.refused ? 'refused' : doc.usable ? 'usable' : 'unusable';
  const statusBox = status === 'usable'
    ? (warnings > 0 ? h('div', { class: 'banner warn-box' }, icon('warning'), h('span', {}, t(warnings === 1 ? 'ui.lototo.tickBox.one' : 'ui.lototo.tickBox.other', { n: warnings }))) : null)
    : h('div', { class: 'banner error' }, icon('warning'),
      h('span', {}, t(status === 'refused' ? 'ui.lototo.refused' : 'ui.lototo.unusable'), ' ',
        h('button', { type: 'button', class: 'link-button inline', onclick: onToCheck }, t('ui.lototo.toCheck'))));
  return h('main', { class: 'work lototo-card-step' },
    h('aside', { class: 'card-aside' },
      h('div', { class: 'card title-card' },
        h('div', { class: 'title-row' }, h('h1', {}, t('ui.lototo.cardTitle', { target: labels[doc.target.id] ?? doc.target.id })),
          h('span', { class: 'concept-badge' }, t('lototo.status.concept'))),
        doc.target.description ? h('div', { class: 'small muted' }, doc.target.description) : null,
        h('div', { class: 'small muted' }, made)),
      statusBox,
      h('button', { type: 'button', onclick: onPrint }, icon('print'), t('ui.lototo.print')),
      h('button', { type: 'button', class: 'secondary', onclick: onMarkdown }, icon('download'), t('ui.lototo.markdown')),
      h('button', { type: 'button', class: 'secondary', onclick: onOther }, t('ui.lototo.other')),
      h('div', { class: 'grow' }),
      h('p', { class: 'small muted' }, t('ui.lototo.conceptNote'))),
    h('section', { class: 'card-scroll', 'aria-label': t('ui.lototo.cardLabel'), tabindex: 0 }, card));
}
