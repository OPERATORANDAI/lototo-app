// Step 2 "Controleren" (CLAUDE.md "Interface"): on the left what the app reads from the P&ID —
// counts and the schema, or the drawing file itself; on the right the findings or the details.
import { EDITABLE_COLLECTIONS } from '../core/edit.js';
import { itemsOf } from '../core/model.js';
import { h } from './dom.js';
import { icon } from './icons.js';

const COUNTED = EDITABLE_COLLECTIONS.filter((c) => c !== 'drawings' && c !== 'junctions');

export function renderCheckView({ project, t, view, onView, drawingChoice, schema, legend, viewer, panel, onPanel, panelContent, canContinue, onNext }) {
  const segment = (id, label, active, onclick, disabled = false) => h('button', {
    type: 'button', role: 'tab', 'aria-selected': String(active), class: active ? 'segment active' : 'segment', disabled, onclick,
  }, label);
  const hasDrawing = drawingChoice.options.length > 0;

  const left = h('section', { class: 'panel schema-panel', 'aria-labelledby': 'check-title' },
    h('div', { class: 'schema-head' },
      h('h1', { id: 'check-title' }, t('ui.step.check')),
      h('span', { class: 'muted small' }, t('ui.check.intro')),
      h('span', { class: 'grow' }),
      h('div', { class: 'segments compact', role: 'tablist', 'aria-label': t('ui.check.view') },
        segment('schema', t('ui.check.schema'), view === 'schema', () => onView('schema')),
        segment('drawing', t('ui.check.drawing'), view === 'drawing', () => onView('drawing'), !hasDrawing))),
    h('ul', { class: 'counts', 'aria-label': t('ui.check.recognised') },
      COUNTED.map((c) => h('li', {}, h('strong', {}, String(itemsOf(project, c).length)), ' ', t(`ui.collection.${c}`)))),
    view === 'drawing' && hasDrawing
      ? h('div', { class: 'schema-area drawing' },
        drawingChoice.options.length > 1
          ? h('label', { class: 'drawing-choice small' }, t('ui.check.whichDrawing'), ' ',
            h('select', { onchange: (e) => drawingChoice.onChoose(e.target.value) },
              drawingChoice.options.map((o) => h('option', { value: o.id, selected: o.id === drawingChoice.current }, o.label))))
          : null,
        viewer)
      : h('div', { class: 'schema-area' }, schema),
    view === 'drawing' && hasDrawing ? null : legend);

  return h('main', { class: 'work check' },
    left,
    h('aside', { class: panel === 'details' ? 'side-panel wide' : 'side-panel' },
      h('div', { class: 'segments', role: 'tablist', 'aria-label': t('ui.step.check') },
        segment('findings', t('ui.panel.findings'), panel === 'findings', () => onPanel('findings')),
        segment('details', t('ui.panel.details'), panel === 'details', () => onPanel('details'))),
      h('div', { class: 'panel side-content' }, panelContent),
      h('button', { type: 'button', disabled: !canContinue, title: canContinue ? null : t('ui.step.locked'), onclick: onNext },
        t('ui.check.next'), ' ', icon('arrow'))));
}
