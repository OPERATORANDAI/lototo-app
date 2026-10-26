// Step 1 "Documenten": one card per documentation layer, all equal, with what it is needed for,
// its status and an add button; beside the grid the outputs and whether they can be made.
// Only the P&ID can be added in this version; the other layers are announced, not faked.
import { LAYER_ROLES, LAYERS, completeness } from '../core/completeness.js';
import { formatDate } from '../core/format.js';
import { formatIssue } from '../core/lototo-render.js';
import { itemsOf } from '../core/model.js';
import { h } from './dom.js';
import { fixFor } from './fixes.js';
import { icon } from './icons.js';

const LAYER_ICONS = { pid: 'file', hmb: 'flow', hazop: 'warning', alarms: 'bell', interlocks: 'matrix', sfc: 'steps' };
const SHOWN_BLOCKERS = 6;

export function renderDocuments({ project, t, labels, readiness, onAddPid, onManualPid, onEditDrawing, onFix, onGoToCheck }) {
  const layers = completeness(project);
  return h('main', { class: 'work documents' },
    h('div', { class: 'work-column' },
      h('div', { class: 'work-title' },
        h('h1', {}, t('ui.step.documents')),
        h('span', { class: 'muted' }, t('ui.documents.intro'))),
      h('div', { class: 'doc-grid' }, LAYERS.map((layer) => layer === 'pid'
        ? pidCard({ project, t, present: layers.present.includes('pid'), onAddPid, onManualPid, onEditDrawing })
        : layerCard(layer, layers.present.includes(layer), t)))),
    outputs({ t, labels, layers, readiness, onFix, onGoToCheck }));
}

function roleBadges(layer, t) {
  return h('div', { class: 'badges' }, LAYER_ROLES[layer].map((role) => {
    if (role === 'baseForSop') {
      const other = LAYERS.find((l) => l !== layer && LAYER_ROLES[l].includes('baseForSop'));
      return h('span', { class: 'badge sop' }, t('ui.role.baseForSop', { other: t(`term.layer.${other}`) }));
    }
    return h('span', { class: role === 'requiredForLototo' ? 'badge required' : 'badge' }, t(`ui.role.${role}`));
  }));
}

// Title and role badges share one wrapping row, so short titles keep the card compact.
function cardHead(layer, t) {
  return h('div', { class: 'card-head' }, icon(LAYER_ICONS[layer]), h('h2', {}, t(`ui.doc.${layer}.title`)), roleBadges(layer, t));
}

function layerCard(layer, present, t) {
  return h('section', { class: 'card doc-card' },
    cardHead(layer, t),
    h('p', { class: 'purpose' }, t(`ui.doc.${layer}.purpose`)),
    h('div', { class: 'grow' }),
    h('p', { class: present ? 'doc-status ok' : 'doc-status' }, t(present ? 'ui.doc.present' : 'ui.doc.missing')),
    h('div', { class: 'card-actions' },
      h('button', { type: 'button', class: 'secondary', disabled: true }, t('ui.doc.add')),
      h('span', { class: 'muted small' }, t('ui.doc.soon'))));
}

function pidCard({ project, t, present, onAddPid, onManualPid, onEditDrawing }) {
  const drawings = itemsOf(project, 'drawings');
  const list = drawings.length === 0
    ? h('p', { class: 'doc-status bad' }, icon('cross'), ' ', t('ui.pid.missing'))
    : h('ul', { class: 'drawing-list' }, drawings.map((d) => drawingRow(d, t, onEditDrawing, drawings.length > 1)));
  // The drawing list shrinks and scrolls; the add actions always stay visible.
  return h('section', { class: present ? 'card doc-card pid' : 'card doc-card pid missing' },
    cardHead('pid', t),
    // Once there is a drawing, its status takes the place of the description.
    drawings.length === 0 ? h('p', { class: 'purpose' }, t('ui.doc.pid.purpose')) : null,
    list,
    h('div', { class: 'grow' }),
    h('div', { class: 'card-actions' },
      h('button', { type: 'button', onclick: onAddPid }, t('ui.pid.add')),
      h('button', { type: 'button', class: 'link-button', onclick: onManualPid }, t('ui.pid.manual'))),
    h('p', { class: 'muted small' }, t('ui.pid.dexpiHint')));
}

// With several drawings each takes one line; the details are in the tooltip.
function drawingRow(d, t, onEditDrawing, compact) {
  const language = t.language;
  const none = t('ui.none');
  const complete = ['revision', 'revisionDate', 'asBuiltVerifiedBy', 'asBuiltVerifiedOn'].every((f) => String(d[f] ?? '').trim() !== '');
  const details = [
    complete ? t('ui.pid.asBuilt', { by: d.asBuiltVerifiedBy, on: formatDate(d.asBuiltVerifiedOn, language) }) : t('ui.pid.incomplete'),
    d.file ? t('ui.pid.file', { name: d.file.name }) : d.dexpi ? null : t('ui.pid.noFile'),
    d.dexpi ? t('ui.pid.dexpi', { name: d.dexpi.file.name }) : null,
  ].filter(Boolean).join(' · ');
  return h('li', { class: complete ? 'drawing ok' : 'drawing bad', title: compact ? details : null },
    icon(complete ? 'check' : 'warning'),
    h('div', { class: 'drawing-text' },
      h('div', {},
        h('strong', {}, t('ui.pid.drawing', {
          number: d.number || d.id,
          revision: d.revision || none,
          revisionDate: d.revisionDate ? formatDate(d.revisionDate, language) : none,
        })),
        d.numberFromFileName ? h('span', { class: 'from-file-name-note' }, ` ${t('ui.fromFileName')}`) : null),
      compact ? null : h('div', { class: 'small' }, details)),
    h('button', {
      type: 'button', class: 'icon-button secondary', onclick: () => onEditDrawing(d.id),
      'aria-label': t('ui.editItem', { item: d.number || d.id }), title: t('ui.editItem', { item: d.number || d.id }),
    }, icon('edit', { size: 14 })));
}

function outputs({ t, labels, layers, readiness, onFix, onGoToCheck }) {
  const meter = h('div', { class: 'card meter' },
    h('div', { class: 'small' }, t('ui.meter', { present: layers.present.length, total: LAYERS.length })),
    h('div', { class: 'meter-bar', 'aria-hidden': 'true' },
      layers.layers.map((l) => h('span', { class: l.present ? 'on' : '' }))));
  return h('aside', { class: 'outputs' },
    h('div', { class: 'work-title' }, h('h2', {}, t('ui.outputs'))),
    meter,
    lototoOutput({ t, labels, readiness, onFix, onGoToCheck }),
    h('section', { class: 'card output' },
      h('div', { class: 'output-head' }, h('h3', {}, t('ui.out.sop')), h('span', { class: 'status-badge' }, t('ui.out.soon'))),
      h('p', { class: 'small' }, t((readiness?.sop.prerequisitesMet ?? layers.canGenerateSop) ? 'ui.out.sopMet' : 'ui.out.sopUnmet'))));
}

function lototoOutput({ t, labels, readiness, onFix, onGoToCheck }) {
  const head = (badge, cls) => h('div', { class: 'output-head' }, h('h3', {}, t('ui.out.lototo')), h('span', { class: `status-badge ${cls}` }, badge));
  if (!readiness) {
    return h('section', { class: 'card output' }, head(t('ui.out.checking'), ''));
  }
  if (readiness.lototo.ready) {
    return h('section', { class: 'card output ready' },
      head(t('ui.out.ready'), 'ok'),
      h('ul', { class: 'checklist' },
        h('li', {}, icon('check'), t('ui.out.readyPid')),
        h('li', {}, icon('check'), t('ui.out.readyNoErrors'))),
      h('button', { type: 'button', onclick: onGoToCheck }, t('ui.out.toCheck'), ' ', icon('arrow')));
  }
  const blockers = readiness.lototo.blockers;
  return h('section', { class: 'card output not-ready' },
    head(t('ui.out.notReady'), 'bad'),
    h('ul', { class: 'checklist' },
      // Each reason says exactly what is missing; where possible a button goes straight to the field.
      blockers.slice(0, SHOWN_BLOCKERS).map((issue) => {
        const fix = fixFor(issue);
        return h('li', {}, icon('cross'), h('span', {}, formatIssue(issue, { labels }, t).message, ' ',
          fix ? h('button', { type: 'button', class: 'link-button small inline', onclick: () => onFix(fix) }, t(`ui.fix.${fix.kind}`)) : null));
      }),
      blockers.length > SHOWN_BLOCKERS ? h('li', { class: 'muted' }, t('ui.out.moreBlockers', { n: blockers.length - SHOWN_BLOCKERS })) : null),
    h('button', { type: 'button', class: 'secondary', onclick: onGoToCheck }, t('ui.out.toFix')));
}
