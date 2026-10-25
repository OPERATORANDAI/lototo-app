// Tag register: one table per collection, with add, edit and delete.
import { EDITABLE_COLLECTIONS } from '../core/edit.js';
import { itemsOf } from '../core/model.js';
import { canIsolate } from '../core/valve-rules.js';
import { h } from './dom.js';

const COLUMNS = {
  drawings: ['number', 'revision', 'revisionDate', 'asBuiltVerifiedBy', 'asBuiltVerifiedOn'],
  equipment: ['tag', 'type', 'description', 'sides'],
  valves: ['tag', 'type', 'body', 'failPosition', 'canIsolate', 'description'],
  blinds: ['tag', 'type', 'position'],
  junctions: ['id', 'tag'],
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
  'valves.body': 'valveBody',
  'blinds.type': 'blindType',
  'terminals.kind': 'terminalKind',
  'drains.destination': 'destination',
  'vents.destination': 'destination',
  'energySources.kind': 'energyKind',
};

export const PROJECT_META = 'project';

export function renderRegister({ project, t, labels, collection, onSelectCollection, onAdd, onEdit, onDelete, onEditProject }) {
  const pills = h('nav', { class: 'pills' },
    h('button', { type: 'button', class: collection === PROJECT_META ? 'pill active' : 'pill', onclick: () => onSelectCollection(PROJECT_META) },
      t('ui.projectMeta')),
    EDITABLE_COLLECTIONS.map((c) => h('button', {
      type: 'button', class: c === collection ? 'pill active' : 'pill', onclick: () => onSelectCollection(c),
    }, `${t(`ui.collection.${c}`)} (${itemsOf(project, c).length})`)));

  if (collection === PROJECT_META) {
    const meta = project.project ?? {};
    const rows = ['name', 'site', 'unit', 'outputLanguage'].map((f) => h('tr', {}, h('th', {}, t(`ui.field.${f}`)), h('td', {}, meta[f] ?? t('ui.none'))));
    return h('section', { class: 'register' }, pills,
      h('table', { class: 'data meta' }, h('tbody', {}, rows)),
      h('p', {}, h('button', { type: 'button', onclick: onEditProject }, t('ui.edit'))));
  }

  const columns = COLUMNS[collection];
  const items = itemsOf(project, collection);
  const header = h('tr', {}, columns.map((f) => h('th', {}, f === 'canIsolate' ? t('ui.col.canIsolate') : t(`ui.field.${f}`))), h('th', {}, t('ui.actions')));
  const body = items.map((item) => h('tr', { ondblclick: () => onEdit(collection, item.id) },
    columns.map((f) => h('td', {}, cell(collection, f, item, t, labels))),
    h('td', { class: 'actions' },
      h('button', { type: 'button', class: 'secondary', onclick: () => onEdit(collection, item.id) }, t('ui.edit')),
      h('button', { type: 'button', class: 'danger', onclick: () => onDelete(collection, item.id) }, t('ui.delete')))));

  return h('section', { class: 'register' }, pills,
    h('p', {}, h('button', { type: 'button', onclick: () => onAdd(collection) }, `${t('ui.add')}: ${t(`ui.collection.${collection}`)}`)),
    items.length === 0
      ? h('p', { class: 'muted' }, t('ui.empty'))
      : h('div', { class: 'table-wrap' }, h('table', { class: 'data' }, h('thead', {}, header), h('tbody', {}, body))));
}

function cell(collection, field, item, t, labels) {
  const none = t('ui.none');
  const ref = (id, side) => (id ? `${labels[id] ?? id}${side ? ` (${t('term.side')} ${side})` : ''}` : none);
  switch (field) {
    case 'canIsolate':
      try {
        return canIsolate(item) ? t('ui.yes') : t('ui.no');
      } catch {
        return '?';
      }
    case 'sides':
      return item.sides?.map((s) => s.id).join(', ') || none;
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
    case 'number':
      if (collection === 'drawings' && item.numberFromFileName) {
        return [item.number, ' ', h('span', { class: 'from-file-name-note' }, t('ui.fromFileName'))];
      }
      return item.number ?? none;
    default: {
      const value = item[field];
      if (value === undefined || value === '') return none;
      const term = TERMS[`${collection}.${field}`];
      return term && t.has(`term.${term}.${value}`) ? t(`term.${term}.${value}`) : String(value);
    }
  }
}
