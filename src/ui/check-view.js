// Step 2 "Controleren": the diagram on the left, findings or the tag register on the right.
// Layout of this step is completed in step 5c (findings per equipment, symbols, drawing tab).
import { h } from './dom.js';
import { icon } from './icons.js';

export function renderCheckView({ t, panel, onPanel, diagram, findings, details, canContinue, onNext }) {
  const tab = (id) => h('button', {
    type: 'button', role: 'tab', 'aria-selected': String(panel === id), class: panel === id ? 'segment active' : 'segment',
    onclick: () => onPanel(id),
  }, t(`ui.panel.${id}`));
  return h('main', { class: 'work check' },
    h('section', { class: 'panel schema-panel' },
      h('div', { class: 'work-title' }, h('h1', {}, t('ui.step.check')), h('span', { class: 'muted' }, t('ui.check.intro'))),
      h('div', { class: 'scroll' }, diagram)),
    h('aside', { class: panel === 'details' ? 'side-panel wide' : 'side-panel' },
      h('div', { class: 'segments', role: 'tablist', 'aria-label': t('ui.step.check') }, tab('findings'), tab('details')),
      h('div', { class: 'panel scroll' }, panel === 'details' ? details : findings),
      h('button', { type: 'button', disabled: !canContinue, title: canContinue ? null : t('ui.step.locked'), onclick: onNext },
        t('ui.check.next'), ' ', icon('arrow'))));
}
