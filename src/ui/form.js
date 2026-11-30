// Schema-driven edit form for one project item. The JSON schema decides which fields exist and
// which are required; the project decides the choices for references (drawings, nodes, sides).
// All labels come from i18n. The form never decides anything about isolation: it only edits data,
// and the live check panel shows what validation and the generator make of it.
import { NODE_COLLECTIONS, itemsOf } from '../core/model.js';
import { validateAgainstSchema } from '../core/schema-check.js';
import { ACTUATED_VALVE_TYPES } from '../core/valve-rules.js';
import { h } from './dom.js';

// Enum fields whose values have a glossary term, by "<definition>.<path>".
const ENUM_TERMS = {
  'equipment.type': 'equipmentType',
  'valve.type': 'valveType',
  'valve.body': 'valveBody',
  'blind.type': 'blindType',
  'terminal.kind': 'terminalKind',
  'attachmentPoint.destination': 'destination',
  'energySource.kind': 'energyKind',
  'energySource.isolationDevice.type': 'isolationDevice',
};
// Arrays of tags that are typed as comma separated text.
const CSV_FIELDS = new Set(['alarms', 'interlocks']);
// Side fields and the field naming the equipment they belong to.
const SIDE_OF = { fromSide: ['from'], toSide: ['to'], side: ['attachedTo', 'section'] };
// Set by the drawing upload or the DEXPI import, not typed in a form; the draft keeps their values.
const HIDDEN_FIELDS = new Set(['drawing.file', 'drawing.numberFromFileName', 'drawing.source', 'drawing.dexpi', 'valve.typeFromDexpi', 'instrument.placedFromDexpi']);
const ID_REF = '#/$defs/id';
const DATE_REF = '#/$defs/date';

// hidden: top-level fields the caller fills itself (e.g. the id); the draft keeps them.
// autoId(draft): the id of a new item, set before checking and on every value() (the user never
// types an id). idNote(draft): text shown under the tag, e.g. the automatic number of an untagged
// junction; it follows what is typed.
export function createItemForm({ schema, defName, value, project, isNew, t, labels, hidden = [], autoId = null, idNote = null }) {
  const draft = structuredClone(value ?? {});
  const body = h('div', { class: 'form-body' });
  const errorsBox = h('div', { class: 'form-errors', role: 'alert' });
  const withId = () => {
    if (isNew && autoId) draft.id = autoId(draft);
  };

  const resolve = (node) => {
    if (!node.$ref) return node;
    const { $ref, ...rest } = node;
    return { ...resolve(schema.$defs[$ref.slice('#/$defs/'.length)]), ...rest };
  };
  const label = (name) => t(`ui.field.${name}`);
  const rerender = () => body.replaceChildren(...objectFields(schema.$defs[defName], draft, defName));

  function objectFields(def, obj, path) {
    const required = new Set(def.required ?? []);
    return Object.entries(def.properties ?? {})
      .map(([name, node]) => field(name, node, obj, `${path}.${name}`, required.has(name)))
      .filter(Boolean);
  }

  function row(name, required, control) {
    return h('label', { class: 'field', 'data-field': name },
      h('span', { class: 'field-label' }, label(name), required ? h('abbr', { title: t('ui.required') }, ' *') : null),
      control);
  }

  function setValue(obj, name, value, required) {
    if (value === '' || value === undefined || (typeof value === 'number' && Number.isNaN(value))) {
      if (required && value === '') obj[name] = '';
      else delete obj[name];
    } else {
      obj[name] = value;
    }
  }

  function field(name, rawNode, obj, path, required) {
    if (HIDDEN_FIELDS.has(path) || (obj === draft && hidden.includes(name))) return null;
    const node = resolve(rawNode);
    if ('const' in node) {
      obj[name] = node.const;
      return null;
    }
    if (Object.hasOwn(SIDE_OF, name)) return sideField(name, obj, required);
    if (rawNode.$ref === ID_REF && name !== 'id') return refField(name, obj, required);
    if (node.enum) return enumField(name, node, obj, path, required);
    switch (node.type) {
      case 'string':
        return textField(name, obj, required, rawNode.$ref === DATE_REF ? 'date' : 'text');
      case 'number':
      case 'integer':
        return numberField(name, obj, required);
      case 'boolean':
        return row(name, required, h('input', {
          type: 'checkbox', checked: obj[name] === true,
          onchange: (e) => setValue(obj, name, e.target.checked, required),
        }));
      case 'object':
        return objectField(name, node, obj, path, required);
      case 'array':
        return arrayField(name, node, obj, path, required);
      default:
        throw new Error(`Unsupported schema node for field ${path}`);
    }
  }

  function textField(name, obj, required, type) {
    const input = h('input', {
      type, value: obj[name] ?? '',
      oninput: (e) => setValue(obj, name, e.target.value, required),
    });
    if (defName === 'drawing' && name === 'number' && obj === draft && draft.numberFromFileName === true) {
      return row(name, required, fromFileNameMarker(input));
    }
    if (name === 'tag' && obj === draft && (autoId || idNote)) {
      const note = idNote ? h('span', { class: 'auto-number-note', 'aria-live': 'polite' }) : null;
      const update = () => {
        withId();
        if (note) note.textContent = idNote(draft) ?? '';
      };
      input.addEventListener('input', update);
      update();
      if (note) return row(name, required, h('div', { class: 'with-note' }, input, note));
    }
    return row(name, required, input);
  }

  // A number proposed from the file name stays marked until the user confirms or changes it.
  function fromFileNameMarker(input) {
    const box = h('div', { class: 'from-file-name' });
    const confirm = () => {
      delete draft.numberFromFileName;
      box.replaceWith(input);
      input.focus();
    };
    input.addEventListener('input', () => { if (draft.numberFromFileName) confirm(); });
    box.append(input, h('span', { class: 'from-file-name-note' }, t('ui.fromFileName'),
      ' ', h('button', { type: 'button', class: 'secondary small', onclick: confirm }, t('ui.fromFileName.confirm'))));
    return box;
  }

  function numberField(name, obj, required) {
    return row(name, required, h('input', {
      type: 'number', step: 'any', value: obj[name] ?? '',
      oninput: (e) => setValue(obj, name, e.target.value === '' ? undefined : Number(e.target.value), required),
    }));
  }

  function select(name, obj, required, options) {
    const current = obj[name] ?? '';
    return h('select', { onchange: (e) => { setValue(obj, name, e.target.value, required); rerender(); } },
      h('option', { value: '', selected: current === '' }, t('ui.choose')),
      options.map((o) => h('option', { value: o.value, selected: o.value === current }, o.text)),
      // Keep an unknown current value visible instead of silently dropping it.
      current !== '' && !options.some((o) => o.value === current) ? h('option', { value: current, selected: true }, `${current} (?)`) : null);
  }

  function enumField(name, node, obj, path, required) {
    const term = ENUM_TERMS[path];
    const options = node.enum.map((v) => ({ value: v, text: term && t.has(`term.${term}.${v}`) ? t(`term.${term}.${v}`) : v }));
    return row(name, required, select(name, obj, required, options));
  }

  function candidates(name) {
    const of = (...collections) => collections.flatMap((c) => itemsOf(project, c).map((item) => ({ id: item.id, collection: c })));
    const nodes = Object.keys(NODE_COLLECTIONS);
    switch (name) {
      case 'drawing': return of('drawings');
      case 'from':
      case 'to': return of(...nodes);
      case 'attachedTo': return of('equipment', 'junctions', 'lines');
      case 'section': return of(...nodes, 'lines');
      case 'target': return of('equipment');
      default: return [];
    }
  }

  // Ids are internal and never shown; a choice reads as its tag (or automatic number) and kind.
  const optionText = (c) => `${labels[c.id] ?? c.id} · ${t(`ui.collection.${c.collection}`)}`;

  function refField(name, obj, required) {
    const options = candidates(name).map((c) => ({ value: c.id, text: optionText(c) }));
    return row(name, required, select(name, obj, required, options));
  }

  // A side can only be chosen on equipment that has sides; elsewhere the field disappears.
  function sideField(name, obj, required) {
    const ownerId = SIDE_OF[name].map((f) => obj[f]).find(Boolean);
    const owner = ownerId === draft.id && defName === 'equipment' ? draft : itemsOf(project, 'equipment').find((e) => e.id === ownerId);
    const sides = owner?.sides ?? [];
    if (sides.length === 0) {
      delete obj[name];
      return null;
    }
    const options = sides.map((s) => ({ value: s.id, text: s.description ? `${s.id} — ${s.description}` : s.id }));
    return row(name, true, select(name, obj, required, options));
  }

  function objectField(name, node, obj, path, required) {
    const present = obj[name] !== undefined;
    const legend = h('legend', {}, label(name));
    if (!required) {
      legend.append(' ', h('label', { class: 'include' },
        h('input', { type: 'checkbox', checked: present, onchange: (e) => {
          if (e.target.checked) obj[name] = {};
          else delete obj[name];
          rerender();
        } }),
        ` ${t('ui.include')}`));
    } else if (!present) {
      obj[name] = {};
    }
    return h('fieldset', { class: 'group' }, legend, obj[name] ? objectFields(node, obj[name], path) : null);
  }

  function arrayField(name, node, obj, path, required) {
    const items = resolve(node.items);
    if (CSV_FIELDS.has(name)) {
      return row(name, required, h('input', {
        type: 'text', value: (obj[name] ?? []).join(', '),
        oninput: (e) => {
          const list = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
          obj[name] = list;
        },
      }));
    }
    if (name === 'feeds') {
      const chosen = new Set(obj[name] ?? []);
      const options = [
        ...itemsOf(project, 'equipment').map((e) => ({ id: e.id, collection: 'equipment' })),
        ...itemsOf(project, 'valves').filter((v) => ACTUATED_VALVE_TYPES.includes(v.type)).map((v) => ({ id: v.id, collection: 'valves' })),
      ];
      return h('fieldset', { class: 'group' }, h('legend', {}, label(name), required ? ' *' : ''),
        options.length === 0 ? h('p', { class: 'muted' }, t('ui.empty')) : null,
        options.map((c) => h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: chosen.has(c.id), onchange: (e) => {
            if (e.target.checked) chosen.add(c.id);
            else chosen.delete(c.id);
            obj[name] = [...chosen];
          } }),
          ` ${optionText(c)}`)));
    }
    if (items.type !== 'object') throw new Error(`Unsupported array field ${path}`);
    const list = obj[name] ?? [];
    return h('fieldset', { class: 'group' }, h('legend', {}, label(name)),
      list.map((entry, i) => h('fieldset', { class: 'entry' },
        h('legend', {}, `${label(name)} ${i + 1} `,
          h('button', { type: 'button', class: 'link', onclick: () => {
            list.splice(i, 1);
            if (list.length === 0 && !required) delete obj[name];
            rerender();
          } }, t('ui.removeEntry'))),
        objectFields(items, entry, path))),
      h('button', { type: 'button', class: 'secondary', onclick: () => {
        obj[name] = [...list, {}];
        rerender();
      } }, t('ui.addEntry')));
  }

  function problems() {
    const errors = validateAgainstSchema(draft, { $defs: schema.$defs, $ref: `#/$defs/${defName}` });
    return errors.map((e) => {
      const segment = e.keyword === 'required' || e.keyword === 'additionalProperties'
        ? e.property
        : e.path.split('/').filter((s) => s !== '' && !/^\d+$/.test(s)).pop() ?? '';
      const problemKey = `ui.problem.${e.keyword}`;
      return t('ui.formError', {
        field: segment ? label(segment) : '—',
        problem: t.has(problemKey) ? t(problemKey) : t('ui.problem.other'),
      });
    });
  }

  rerender();
  return {
    element: h('div', { class: 'item-form' }, errorsBox, body),
    value: () => {
      withId();
      return structuredClone(draft);
    },
    // Returns true when the item matches the schema; otherwise lists what is missing.
    check() {
      withId();
      const list = problems();
      errorsBox.replaceChildren(...(list.length > 0 ? [h('p', {}, t('ui.formErrors')), h('ul', {}, list.map((p) => h('li', {}, p)))] : []));
      return list.length === 0;
    },
    showError(message) {
      errorsBox.replaceChildren(h('p', {}, message));
    },
    // Brings one field into view and focus, e.g. the missing revision of a drawing.
    focus(name) {
      const field = body.querySelector(`[data-field="${CSS.escape(name)}"]`);
      const control = field?.querySelector('input, select, textarea');
      if (!control) return false;
      field.classList.add('attention');
      control.scrollIntoView({ block: 'center' });
      control.focus();
      return true;
    },
  };
}
