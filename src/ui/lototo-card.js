// The LOTOTO as a card in the style of a work permit, printable on A4 (CLAUDE.md "Interface").
// What is on it comes from the LOTOTO document and its card layout (src/core/lototo-card.js);
// the sentences are those of the Markdown export (src/core/lototo-render.js), in the output
// language. Tags and other plant data are shown verbatim. The card is paper: it keeps its light
// colours in dark mode and in print.
import { formatDateTime } from '../core/format.js';
import { lototoText } from '../core/lototo-render.js';
import { h } from './dom.js';
import { icon } from './icons.js';

const ENERGY_ICON = {
  electrical: 'bolt', pneumatic: 'gauge', hydraulic: 'gauge', steam: 'thermo', mechanical: 'cog', other: 'cog',
  pressure: 'gauge', temperature: 'thermo', lock: 'lock',
};

const tick = () => h('span', { class: 'tick', 'aria-hidden': 'true' });

export function renderLototoCard({ doc, card, t }) {
  const x = lototoText(doc, t);
  const energyName = (energy) => (energy === 'lock' ? t('lototo.card.position.locked') : x.energyText(energy));
  const energyIcon = (energy, size = 14) => (energy
    ? h('span', { class: `energy-icon energy-${energy}`, role: 'img', 'aria-label': energyName(energy), title: energyName(energy) }, icon(ENERGY_ICON[energy] ?? 'cog', { size }))
    : null);
  const section = (title, ...content) => h('section', { class: 'card-section' }, h('h2', {}, title), ...content);

  return h('article', { class: `lototo-card ${card.status}`, lang: t.language, 'aria-label': t('lototo.title', { target: x.label(doc.target.id) }) },
    h('div', { class: 'concept-bar' }, t('lototo.card.conceptBar')),
    card.status === 'usable' ? null : h('div', { class: 'unusable-bar' }, t(card.status === 'refused' ? 'lototo.banner.refused' : 'lototo.banner.unusable')),
    titleBlock(doc, x, t),
    headerGrid(doc, x, t),
    card.energies.length > 0 ? section(t('lototo.card.h.energy'), energies(doc, card, x, t, energyIcon)) : null,
    card.errors.length > 0 ? section(t('lototo.card.h.errors'), card.errors.map((g) => issueBox(g, x, 'error'))) : null,
    !doc.refused && doc.additionalEquipment.length > 0
      ? section(`⚠ ${t('lototo.h.additionalEquipment')}`, h('div', { class: 'box additional' },
        h('ul', {}, doc.additionalEquipment.map((e) => h('li', {}, t('lototo.additionalEquipment.item', {
          equipment: x.label(e.id), type: t(`term.equipmentType.${e.type}`), path: x.path(e.path),
        }))))))
      : null,
    card.warnings.length > 0 ? section(t('lototo.card.h.warnings'), card.warnings.map((g) => issueBox(g, x, 'warning'))) : null,
    card.dexpiValves.length > 0
      ? section(`⚠ ${t('lototo.h.dexpiValves')}`, h('div', { class: 'box issue warning dexpi-valves' },
        h('div', {}, h('p', { class: 'note' }, t('lototo.dexpiValves.note')),
          h('ul', { class: 'tick-list' }, card.dexpiValves.map((v) => h('li', {}, tick(), x.dexpiValveText(v)))))))
      : null,
    infos(card, x, t),
    doc.refused ? null : section(t('lototo.card.h.sections'), h('p', { class: 'note' }, t('lototo.sections.explanation')), sectionsTable(doc, x, t)),
    card.status === 'unusable' ? section(t('lototo.card.h.analysis'), analysisTables(doc, x, t)) : null,
    card.rows.length > 0 ? section(t('lototo.card.h.steps'), stepsTable(doc, card, x, t, energyIcon)) : null,
    card.rows.length > 0 ? section(t('lototo.card.h.tryOut'), tryOutTable(card, x, t, energyIcon, energyName)) : null,
    card.status === 'usable' ? section(t('lototo.h.approval'), approval(card, t)) : null,
    h('footer', { class: 'card-footer' },
      h('p', {}, t('lototo.disclaimer')),
      h('p', {}, t('lototo.card.footer.hash', { hash: doc.inputHash, output: doc.outputHash ?? t('lototo.none') }))));
}

function titleBlock(doc, x, t) {
  const target = doc.target;
  const about = [target.description, target.type && t(`term.equipmentType.${target.type}`)].filter(Boolean).join(' · ');
  return h('div', { class: 'title-block' },
    h('div', {}, h('div', { class: 'big' }, 'LOTOTO'), h('div', { class: 'sub' }, t('lototo.card.subtitle'))),
    h('div', { class: 'target' }, h('div', { class: 'big' }, x.label(target.id)), about ? h('div', { class: 'sub' }, about) : null));
}

function headerGrid(doc, x, t) {
  const none = t('lototo.none');
  const field = (label, value, cls = '') => h('div', { class: `cell ${cls}` }, h('div', { class: 'label' }, label), h('div', { class: 'value' }, value));
  const installation = [doc.project.name, doc.project.site, doc.project.unit].filter(Boolean).join(' · ') || none;
  const drawings = doc.drawings.length === 0 ? none : doc.drawings.map((d) => h('div', { class: 'drawing' },
    h('div', { class: 'strong' }, t('lototo.card.drawing', {
      number: d.number ?? d.id, revision: d.revision || none, revisionDate: d.revisionDate ? x.date(d.revisionDate) : none,
    })),
    d.file ? h('div', { class: 'file' },
      t(d.file.included ? 'lototo.card.drawingFile' : 'lototo.card.drawingFile.notIncluded', { name: d.file.name }), h('br'),
      'SHA-256 ', h('span', { class: 'mono' }, d.file.sha256)) : null,
    d.dexpi ? h('div', { class: 'file' },
      t(d.dexpi.included ? 'lototo.card.dexpiFile' : 'lototo.card.dexpiFile.notIncluded', { name: d.dexpi.name }), h('br'),
      'SHA-256 ', h('span', { class: 'mono' }, d.dexpi.sha256)) : null));
  const asBuilt = doc.drawings.length === 0 ? none : doc.drawings.map((d) => {
    const params = { number: d.number ?? d.id, by: d.asBuiltVerifiedBy || none, on: d.asBuiltVerifiedOn ? x.date(d.asBuiltVerifiedOn) : none };
    return h('div', { class: 'strong' }, t(doc.drawings.length > 1 ? 'lototo.card.asBuiltOf' : 'lototo.card.asBuilt', params));
  });
  const layerName = (id) => t(`term.layer.${id}`);
  const layers = t('lototo.card.layers', {
    used: doc.layers.used.map(layerName).join(', '),
    notIncluded: doc.layers.notIncluded.map((l) => t(l.present ? 'lototo.layer.presentNotUsed' : 'lototo.layer.notPresent', { layer: layerName(l.id) })).join(', ') || none,
  });
  const short = (value) => h('span', { class: 'strong mono', title: value }, value.replace(/^sha256:/, '').slice(0, 8));
  return h('div', { class: 'header-grid' },
    field(t('lototo.card.f.installation'), h('span', { class: 'strong' }, installation)),
    field(t('lototo.card.f.permit'), h('span', { class: 'write-in' })),
    field(t('lototo.card.f.drawing'), drawings),
    field(t('lototo.card.f.asBuilt'), asBuilt),
    field(t('lototo.card.f.generatedAt'), h('span', { class: 'strong' }, formatDateTime(doc.generatedAt, t.language))),
    field(t('lototo.card.f.version'), h('span', { class: 'strong' }, doc.appVersion ? t('lototo.madeWith', { version: doc.appVersion }) : none)),
    field(t('lototo.card.f.inputHash'), short(doc.inputHash)),
    field(t('lototo.card.f.outputHash'), doc.outputHash ? short(doc.outputHash) : none),
    field(t('lototo.card.f.layers'), layers, 'wide'));
}

function energies(doc, card, x, t, energyIcon) {
  const source = (id) => doc.energySources.find((s) => s.id === id);
  const body = (e) => {
    if (e.kind === 'pressure') return t(e.sections === 1 ? 'lototo.card.energy.pressure.one' : 'lototo.card.energy.pressure.other', { n: e.sections });
    if (e.kind === 'temperature') return t('lototo.card.energy.temperature');
    return e.sources.map((id) => {
      const s = source(id);
      return h('div', {}, [x.label(id), s.rating].filter(Boolean).join(', '), ' · ', x.deviceText(s.device));
    });
  };
  return h('div', { class: 'energy-grid' }, card.energies.map((e) => h('div', { class: `energy-box energy-${e.kind}` },
    energyIcon(e.kind, 22),
    h('div', {}, h('div', { class: 'strong' }, h('span', { class: 'cap' }, x.energyText(e.kind))), body(e)))));
}

// One issue with what follows from it; a warning gets a tick box for the approver. The heading
// above the boxes already says how severe they are.
function issueBox(group, x, severity) {
  const text = (issue) => x.issueMessage(issue);
  return h('div', { class: `box issue ${severity}` },
    severity === 'warning' ? tick() : null,
    icon(severity === 'warning' ? 'warning' : 'cross', { size: 18 }),
    h('div', {}, text(group.main),
      group.related.length > 0
        ? h('div', { class: 'related' }, x.t('lototo.issues.related'), h('ul', {}, group.related.map((r) => h('li', {}, text(r)))))
        : null));
}

function infos(card, x, t) {
  // The affected instruments carry the advice of the Markdown export.
  const items = card.infos.flatMap((g) => [g.main, ...g.related]).map((i) => h('li', {}, x.issueMessage(i),
    i.code === 'I_INSTRUMENTS_AFFECTED' ? ` ${t('lototo.instruments.note')}` : null));
  if (items.length === 0) return null;
  return h('section', { class: 'card-section' }, h('div', { class: 'box infos' }, h('h2', {}, t('lototo.card.h.infos')), h('ul', {}, items)));
}

function sectionsTable(doc, x, t) {
  const dest = (item) => `${x.label(item.id)} (${t(`term.destination.${item.destination}`)})`;
  const overrides = (list) => list.map((o) => t('lototo.override.cell', { method: o.method }));
  const cell = (items) => (items.length > 0 ? items.map((i) => h('div', {}, i)) : h('strong', {}, t('lototo.none')));
  return table([t('lototo.col.section'), t('lototo.col.members'), t('lototo.col.vents'), t('lototo.col.drains')], doc.sections.map((s) => [
    h('strong', {}, String(s.number)),
    [x.members(s.members), s.boundaries.length > 0 ? h('div', { class: 'muted' }, t('lototo.section.between', { points: x.list(s.boundaries.map((id) => x.label(id))) })) : null],
    cell([...s.vents.map(dest), ...s.openEnds.map((id) => t('lototo.openEnd', { terminal: x.label(id) })), ...overrides(s.overrides.noVent)]),
    cell([...s.drains.map(dest), ...overrides(s.overrides.noDrain)]),
  ]), { class: 'sections', widths: ['3.5rem'] });
}

// For a LOTOTO with errors: what the analysis found, without steps (CLAUDE.md).
function analysisTables(doc, x, t) {
  return [
    h('h3', {}, t('lototo.h.isolationPoints')),
    table([t('lototo.col.tag'), t('lototo.col.type'), t('lototo.col.description'), t('lototo.col.action')], doc.isolationPoints.map((p) => [
      h('strong', {}, x.label(p.id)), x.pointType(p), p.description ?? t('lototo.none'),
      t(p.actuated ? 'lototo.action.close-secure-isolate' : `lototo.action.${p.action}`),
    ])),
    h('h3', {}, t('lototo.h.energy')),
    table([t('lototo.col.source'), t('lototo.col.kind'), t('lototo.col.device'), t('lototo.col.feeds')], doc.energySources.map((s) => [
      h('strong', {}, x.label(s.id)), [x.energyText(s.kind), s.rating].filter(Boolean).join(', '), x.deviceText(s.device),
      s.feeds.map((id) => x.label(id)).join(', '),
    ])),
  ];
}

function stepsTable(doc, card, x, t, energyIcon) {
  const point = (id) => doc.isolationPoints.find((p) => p.id === id);
  const source = (id) => doc.energySources.find((s) => s.id === id);
  // An isolation device is known in the plant by its own tag (e.g. the breaker), else the source.
  const lockName = (id) => source(id)?.device?.tag ?? x.label(id);
  const sourcesText = (ids) => ids.map((id) => x.sourceText(source(id))).join('; ');
  const sectionOf = (n) => doc.sections.find((s) => s.number === n);
  const sectionItem = (n, collection, id) => {
    const item = sectionOf(n)[collection].find((i) => i.id === id);
    const destination = t(`term.destination.${item.destination}`);
    return item.description
      ? t('lototo.card.description.sectionItem', { section: n, description: item.description, destination })
      : t('lototo.card.description.sectionDestination', { section: n, destination });
  };
  const withType = (p) => [p.description ?? '', h('div', { class: 'muted' }, x.pointType(p))];
  const equipmentDescription = (id) => (id === doc.target.id
    ? doc.target.description ?? t(`term.equipmentType.${doc.target.type}`)
    : t(`term.equipmentType.${doc.additionalEquipment.find((e) => e.id === id)?.type ?? 'other'}`));

  const describe = (row) => {
    const { step } = row;
    switch (row.kind) {
      case 'notify':
        return [t('lototo.card.description.notify'), t('lototo.card.action.notify', { target: x.label(doc.target.id) })];
      case 'stop':
        return [equipmentDescription(step.equipment), t('lototo.card.action.stop')];
      case 'isolateEnergy': {
        const s = source(step.source);
        const device = s.device ? t(`term.isolationDevice.${s.device.type}`) : t('lototo.none');
        return [[t('lototo.card.description.device', { device, source: x.label(s.id) }), s.device?.location ? ` (${s.device.location})` : ''],
          t('lototo.card.action.isolateEnergy')];
      }
      case 'closeValve':
        return [withType(point(step.point)), t('lototo.card.action.closeValve')];
      case 'closeActuatedValve': {
        const p = point(step.point);
        return [withType(p), t('lototo.card.action.closeActuatedValve', { mechanicalLock: p.mechanicalLock, sources: sourcesText(p.actuatorSources) })];
      }
      case 'blind': {
        const p = point(step.point);
        return [withType(p), t(`lototo.card.action.blind.${p.type}`)];
      }
      case 'failOpenIsolate': {
        const valve = doc.failOpenValves.find((v) => v.id === step.valve);
        return [t('lototo.card.description.failOpen'), t('lototo.card.action.failOpenIsolate', { sources: sourcesText(valve.energySources) })];
      }
      case 'failOpenVerify':
        return [t('lototo.card.description.failOpen'), t('lototo.card.action.failOpenVerify')];
      case 'lockAndTag':
        return [t('lototo.card.description.lockAndTag'), t('lototo.card.action.lockAndTag', { steps: x.list(row.lockRows.map(String)) })];
      case 'vent':
        return [sectionItem(step.section, 'vents', step.vent), t('lototo.card.action.vent')];
      case 'ventOpenEnd':
        return [t('lototo.card.description.openEnd', { section: step.section }), t('lototo.card.action.ventOpenEnd')];
      case 'ventOverride':
      case 'drainOverride':
        return [t('lototo.card.description.section', { section: step.section }),
          t(`lototo.card.action.${row.kind}`, { ...step.override, on: x.date(step.override.on) })];
      case 'drain':
        return [sectionItem(step.section, 'drains', step.drain), t('lototo.card.action.drain')];
      case 'closeHeaderDrain':
        return [sectionItem(step.section, 'drains', step.drain),
          t('lototo.card.action.closeHeaderDrain', { vents: step.vents.map((id) => x.ventLabel(step.section, id)).join(', ') })];
      case 'keepOpen':
        return [t(step.exceptHeaderDrains ? 'lototo.card.description.keepOpen.exceptHeaderDrains' : 'lototo.card.description.keepOpen'),
          t('lototo.card.action.keepOpen')];
      default:
        throw new Error(`Unknown LOTOTO step kind: ${row.kind}`);
    }
  };

  const lockCell = (row) => {
    if (row.kind === 'lockAndTag') return h('td', { class: 'lock see' }, t('lototo.card.lockSee', { steps: x.list(row.lockRows.map(String)) }));
    if (row.locks.length === 0) return h('td', { class: 'lock na' });
    if (row.locks.length === 1) return h('td', { class: 'lock' });
    return h('td', { class: 'lock several' }, row.locks.map((id) => h('div', {}, `${lockName(id)}:`)));
  };
  const tagNames = (row) => (row.kind === 'isolateEnergy' || row.kind === 'lockAndTag'
    ? row.tags.map((id) => (source(id) ? lockName(id) : x.label(id)))
    : row.tags.map((id) => x.label(id)));

  const rows = card.rows.map((row) => {
    if (row.kind === 'tryOut') {
      return h('tr', { class: 'try-out-row' }, h('td', { class: 'nr' }, String(row.number)), h('td', { colspan: 6 }, t('lototo.card.action.tryOut')));
    }
    const [description, action] = describe(row);
    const tags = tagNames(row);
    return h('tr', { class: row.kind === 'lockAndTag' ? 'lock-row' : null },
      h('td', { class: 'nr' }, h('span', { class: 'nr-cell' }, String(row.number), energyIcon(row.energy))),
      h('td', { class: 'tag' }, tags.length > 0 ? tags.map((tag) => h('div', {}, tag)) : h('span', { class: 'muted' }, t('lototo.none'))),
      h('td', { class: 'text' }, description),
      h('td', { class: 'text' }, action),
      h('td', { class: 'position' }, row.position ? t(`lototo.card.position.${row.position}`) : h('span', { class: 'muted' }, t('lototo.none'))),
      lockCell(row),
      h('td', { class: 'done' }, tick()));
  });
  return h('table', { class: 'card-table steps' },
    h('thead', {}, h('tr', {},
      h('th', { class: 'nr' }, t('lototo.card.col.step')), h('th', { class: 'tag' }, t('lototo.col.tag')), h('th', {}, t('lototo.col.description')),
      h('th', {}, t('lototo.card.col.action')), h('th', { class: 'position' }, t('lototo.card.col.position')),
      h('th', { class: 'lock' }, t('lototo.card.col.lock')),
      h('th', { class: 'done' }, h('span', { class: 'visually-hidden' }, t('lototo.card.col.done')), icon('check', { size: 14 })))),
    h('tbody', {}, rows));
}

function tryOutTable(card, x, t, energyIcon, energyName) {
  const tryOut = card.rows.find((r) => r.kind === 'tryOut');
  const checkText = (check) => {
    if (check.check === 'voltageTest') {
      return [t('lototo.card.tryOut.voltageTest', { equipment: x.label(check.equipment) }),
        h('div', { class: 'choices' },
          h('span', {}, tick(), t('lototo.card.tryOut.done')), h('span', {}, tick(), t('lototo.card.tryOut.notNeeded')))];
    }
    if (check.check === 'pressure' && check.gauges.length === 0) {
      return [t('lototo.card.tryOut.pressureNoGauge', { section: check.section, vents: x.pressureVents(check) }),
        h('div', { class: 'box issue warning small' }, icon('warning', { size: 14 }), t('lototo.card.tryOut.noGaugeWarning'))];
    }
    return x.checkText(check);
  };
  const empty = () => h('td', { class: 'write' });
  const rows = tryOut.groups.flatMap((g) => [
    h('tr', { class: `group energy-${g.energy}` }, h('td', { colspan: 5 }, h('span', { class: 'group-name cap' }, energyIcon(g.energy, 16), energyName(g.energy)))),
    ...g.checks.map((c) => h('tr', {}, h('td', { class: 'nr' }, c.number), h('td', {}, checkText(c.check)), empty(), empty(), empty())),
  ]);
  return h('table', { class: 'card-table try-out' },
    h('thead', {}, h('tr', {},
      h('th', { class: 'nr' }, t('lototo.col.nr')), h('th', {}, t('lototo.col.check')), h('th', { class: 'name' }, t('lototo.col.name')),
      h('th', { class: 'date' }, t('lototo.col.date')), h('th', { class: 'initials' }, t('lototo.card.col.initials')))),
    h('tbody', {}, rows));
}

function approval(card, t) {
  return [
    h('p', { class: 'note' }, t('lototo.approval.text'), ' ', t('lototo.approval.sameHashes')),
    card.warnings.length + card.dexpiValves.length > 0 ? h('div', { class: 'approval-check' }, tick(), t('lototo.card.approval.warnings')) : null,
    h('div', { class: 'sign-grid' }, ['name', 'role', 'date', 'signature'].map((f) => h('div', {}, t(`lototo.card.approval.${f}`)))),
  ];
}

function table(headers, rows, { class: cls = '', widths = [] } = {}) {
  return h('table', { class: `card-table ${cls}` },
    h('thead', {}, h('tr', {}, headers.map((text, i) => h('th', { style: widths[i] ? `width:${widths[i]}` : null }, text)))),
    h('tbody', {}, rows.map((cells) => h('tr', {}, cells.map((c) => h('td', {}, c))))));
}
