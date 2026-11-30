// "Details / bewerken" panel of step 2: the kinds of components on the left, the tag list on the
// right. A row is selected with a click (and ringed in the schema); editing opens the form in
// this panel, so the schema stays in view. Delete is refused while something refers to the item.
import { EDITABLE_COLLECTIONS, isAutoNumbered } from '../core/edit.js';
import { formatDate } from '../core/format.js';
import { itemsOf } from '../core/model.js';
import { canIsolate } from '../core/valve-rules.js';
import { h } from './dom.js';
import { icon } from './icons.js';

export const PROJECT_META = 'project';

const COLUMNS = {
  drawings: ['number', 'revision', 'revisionDate', 'asBuiltVerifiedBy', 'asBuiltVerifiedOn'],
  equipment: ['tag', 'type', 'description', 'sides'],
  valves: ['tag', 'type', 'description', 'canIsolate'],
  blinds: ['tag', 'type', 'position'],
  junctions: ['tag'],
  terminals: ['tag', 'kind', 'connectsTo'],
  lines: ['tag', 'from', 'to', 'medium'],
  drains: ['tag', 'attachedTo', 'destination'],
  vents: ['tag', 'attachedTo', 'destination'],
  instruments: ['tag', 'type', 'attachedTo'],
  energySources: ['tag', 'kind', 'rating', 'feeds', 'isolationDevice'],
};

// Glossary group for enum columns, by "<collection>.<field>".
const TERMS = {
  'equipment.type': 'equipmentType',
  'valves.type': 'valveType',
  'blinds.type': 'blindType',
  'terminals.kind': 'terminalKind',
  'drains.destination': 'destination',
  'vents.destination': 'destination',
  'energySources.kind': 'energyKind',
};

export function renderDetails({ project, t, labels, collection, selected, editor, onSelectCollection, onSelectItem, onAdd, onEdit, onDelete, onEditProject, convertible = () => false, onConvert = null }) {
  const nav = h('nav', { class: 'kinds', 'aria-label': t('ui.details.kinds') },
    h('ul', {},
      [PROJECT_META, ...EDITABLE_COLLECTIONS].map((c) => h('li', {},
        h('button', {
          type: 'button', class: c === collection ? 'kind active' : 'kind', 'aria-current': c === collection ? 'true' : null,
          onclick: () => onSelectCollection(c),
        },
        h('span', {}, c === PROJECT_META ? t('ui.projectMeta') : t(`ui.collection.${c}`)),
        c === PROJECT_META ? null : h('span', { class: 'count' }, String(itemsOf(project, c).length)))))));

  return h('div', { class: 'details' }, nav,
    h('div', { class: 'details-main' }, editor ?? (collection === PROJECT_META
      ? projectMeta(project, t, onEditProject)
      : table({ project, t, labels, collection, selected, onSelectItem, onAdd, onEdit, onDelete, convertible, onConvert }))));
}

// The form of an item being edited, shown in place of the table; notice: an optional element
// above the fields (e.g. an instrument location to check on site).
export function renderEditor({ title, form, t, notice = null, onCancel, onSave }) {
  return h('form', { class: 'panel-editor', onsubmit: (e) => { e.preventDefault(); onSave(); } },
    h('h3', {}, title),
    notice,
    h('div', { class: 'scroll editor-fields' }, form.element),
    h('div', { class: 'dialog-actions' },
      h('button', { type: 'button', class: 'secondary', onclick: onCancel }, t('ui.cancel')),
      h('button', { type: 'submit' }, t('ui.save'))));
}

function projectMeta(project, t, onEditProject) {
  const meta = project.project ?? {};
  return h('div', { class: 'details-section' },
    h('div', { class: 'details-head' }, h('h3', {}, t('ui.projectMeta')), h('span', { class: 'grow' }),
      h('button', { type: 'button', class: 'secondary small', onclick: onEditProject }, icon('edit', { size: 14 }), t('ui.edit'))),
    h('table', { class: 'data meta' }, h('tbody', {},
      ['name', 'site', 'unit', 'outputLanguage'].map((f) => h('tr', {}, h('th', {}, t(`ui.field.${f}`)), h('td', {}, meta[f] ?? t('ui.none')))))));
}

function table({ project, t, labels, collection, selected, onSelectItem, onAdd, onEdit, onDelete, convertible, onConvert }) {
  const columns = COLUMNS[collection];
  const items = itemsOf(project, collection);
  const iconButton = (name, label, cls, onclick) => h('button', { type: 'button', class: `icon-button ${cls}`, 'aria-label': label, title: label, onclick },
    icon(name, { size: 14 }));
  const rows = items.map((item) => {
    const label = labels[item.id] ?? item.id;
    return h('tr', {
      class: item.id === selected ? 'selected' : null, tabindex: 0,
      onclick: () => onSelectItem(collection, item.id),
      ondblclick: () => onEdit(collection, item.id),
      onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onEdit(collection, item.id); },
    },
    columns.map((f) => h('td', {}, cell(collection, f, item, t, labels))),
    h('td', { class: 'actions' },
      collection === 'valves' && onConvert && convertible(item.id)
        ? h('button', { type: 'button', class: 'secondary small convert', onclick: (e) => { e.stopPropagation(); onConvert(item.id); } }, t('ui.branch.convert'))
        : null,
      iconButton('edit', t('ui.editItem', { item: label }), 'secondary', (e) => { e.stopPropagation(); onEdit(collection, item.id); }),
      iconButton('trash', t('ui.deleteItem', { item: label }), 'danger', (e) => { e.stopPropagation(); onDelete(collection, item.id); })));
  });
  return h('div', { class: 'details-section' },
    h('div', { class: 'details-head' },
      h('h3', {}, t(`ui.collection.${collection}`)),
      h('span', { class: 'grow' }),
      h('button', { type: 'button', class: 'secondary small', onclick: () => onAdd(collection) }, `+ ${t('ui.add')}`)),
    items.length === 0
      ? h('p', { class: 'muted' }, t('ui.empty'))
      : h('div', { class: 'scroll table-scroll' },
        h('table', { class: 'data' },
          h('thead', {}, h('tr', {},
            columns.map((f) => h('th', {}, f === 'canIsolate' ? t('ui.col.canIsolate') : t(`ui.field.${f}`))),
            h('th', {}, h('span', { class: 'visually-hidden' }, t('ui.actions'))))),
          h('tbody', {}, rows))),
    h('p', { class: 'muted small' }, t('ui.details.hint')));
}

function cell(collection, field, item, t, labels) {
  const none = t('ui.none');
  const ref = (id, side) => (id ? `${labels[id] ?? id}${side ? ` (${sideName(t, side)})` : ''}` : none);
  switch (field) {
    case 'canIsolate':
      try {
        return canIsolate(item) ? t('ui.yes') : h('strong', { class: 'sev-warning' }, t('ui.col.canIsolate.no'));
      } catch {
        return '?';
      }
    case 'sides':
      return item.sides?.map((s) => sideName(t, s.id, s.description)).join(', ') || none;
    case 'from':
      return ref(item.from, item.fromSide);
    case 'to':
      return ref(item.to, item.toSide);
    case 'attachedTo':
      return ref(item.attachedTo, item.side);
    case 'feeds':
      return (item.feeds ?? []).map((id) => labels[id] ?? id).join(', ') || none;
    case 'isolationDevice': {
      const d = item.isolationDevice;
      return d ? [t(`term.isolationDevice.${d.type}`), d.tag].filter(Boolean).join(' ') : none;
    }
    case 'tag':
      // An untagged junction or line is shown by its automatic number, marked as such.
      if (isAutoNumbered(collection, item)) return [item.id, ' ', h('span', { class: 'auto-number-mark' }, t('ui.autoNumber'))];
      return item.tag ?? none;
    case 'number':
      if (collection === 'drawings' && item.numberFromFileName) {
        return [item.number, ' ', h('span', { class: 'from-file-name-note' }, t('ui.fromFileName'))];
      }
      return item.number ?? none;
    case 'revisionDate':
    case 'asBuiltVerifiedOn':
      return item[field] ? formatDate(item[field], t.language) : none;
    default: {
      const value = item[field];
      if (value === undefined || value === '') return none;
      const term = TERMS[`${collection}.${field}`];
      return term && t.has(`term.${term}.${value}`) ? t(`term.${term}.${value}`) : String(value);
    }
  }
}

// Same rule as on the LOTOTO: glossary term, else the description, else the id.
function sideName(t, id, description) {
  if (t.has(`term.side.${id}`)) return t(`term.side.${id}`);
  return description ?? `${t('term.side')} ${id}`;
}
