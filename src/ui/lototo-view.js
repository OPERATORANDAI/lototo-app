// LOTOTO tab: choose equipment and output language, generate, and show the text version.
// The print/PDF layout follows in step 8.
import { SUPPORTED_LANGUAGES } from '../i18n/i18n.js';
import { itemsOf } from '../core/model.js';
import { h } from './dom.js';

export function renderLototoView({ project, t, labels, state, onGenerate, onTarget, onOutputLanguage }) {
  const equipment = itemsOf(project, 'equipment');
  const target = state.target ?? equipment[0]?.id ?? '';
  const controls = h('div', { class: 'controls' },
    h('label', {}, `${t('ui.lototo.target')} `,
      h('select', { onchange: (e) => onTarget(e.target.value) },
        equipment.map((e) => h('option', { value: e.id, selected: e.id === target }, labels[e.id] ?? e.id)))),
    h('label', {}, `${t('ui.outputLanguage')} `,
      h('select', { onchange: (e) => onOutputLanguage(e.target.value) },
        SUPPORTED_LANGUAGES.map((lang) => h('option', { value: lang, selected: lang === state.outputLanguage }, lang.toUpperCase())))),
    h('button', { type: 'button', disabled: !target, onclick: () => onGenerate(target) }, t('ui.lototo.generate')));

  if (!state.doc) return h('section', { class: 'lototo' }, controls, h('p', { class: 'muted' }, t('ui.lototo.none')));

  const status = state.doc.refused ? 'refused' : state.doc.usable ? 'usable' : 'unusable';
  return h('section', { class: 'lototo' }, controls,
    h('p', { class: `status ${status}` }, t(`ui.lototo.status.${status}`)),
    h('p', { class: 'muted' }, t('ui.lototo.printLater')),
    h('pre', { class: 'lototo-text' }, state.text));
}
