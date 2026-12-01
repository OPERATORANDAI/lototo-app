// Renders a LOTOTO document (src/core/lototo.js) as Markdown in the language of the translator.
// Tags, line numbers and other plant data are inserted verbatim and never translated.
// Dates and times use the notation of the output language, in local time (timeZone: IANA name,
// default the runtime's own). This text form is the Markdown export and is used in tests.
import { formatDate, formatDateTime } from './format.js';

export function renderLototoMarkdown(doc, t, { timeZone } = {}) {
  const r = new Renderer(doc, t, { timeZone });
  return r.render();
}

// The text building blocks (labels, issue messages, section names, try-out checks, ...) for
// another layout of the same document, such as the LOTOTO card, so both say the same.
export function lototoText(doc, t, { timeZone } = {}) {
  return new Renderer(doc, t, { timeZone });
}

// One issue as plain text, e.g. for the live check panel of the editor.
export function formatIssue(issue, { labels, sections = [], sideDescriptions = {}, autoNumbered = [] }, t) {
  const r = new Renderer({ labels, sections, sideDescriptions, autoNumbered }, t);
  return { severity: t(`term.severity.${issue.severity}`), message: r.issueMessage(issue) };
}

class Renderer {
  constructor(doc, t, { timeZone } = {}) {
    this.doc = doc;
    this.t = t;
    this.timeZone = timeZone;
    this.autoNumbered = new Set(doc.autoNumbered ?? []);
    this.out = [];
  }

  render() {
    const { doc, t } = this;
    this.line(`# ${t('lototo.title', { target: this.label(doc.target.id) })}`);
    this.line(`_${t('lototo.subtitle')}_`);
    this.line('');
    this.line(`> **${t('lototo.banner.concept')}**`);
    if (doc.refused) this.line(`>\n> **${t('lototo.banner.refused')}**`);
    else if (!doc.usable) this.line(`>\n> **${t('lototo.banner.unusable')}**`);

    this.general();
    this.drawings();
    this.layers();
    this.issues();
    if (!doc.refused) {
      this.dexpiValves();
      this.additionalEquipment();
      this.isolationPoints();
      this.energySources();
      this.sections();
      this.instruments();
      if (doc.usable) this.steps();
    }
    this.approval();
    return `${this.out.join('\n')}\n`;
  }

  // ---------- sections of the document ----------

  general() {
    const { doc, t } = this;
    const installation = [doc.project.name, doc.project.site, doc.project.unit].filter(Boolean).join(' — ');
    const target = doc.target.type
      ? `${this.label(doc.target.id)} — ${t(`term.equipmentType.${doc.target.type}`)}${doc.target.description ? ` (${doc.target.description})` : ''}`
      : this.label(doc.target.id);
    this.heading(t('lototo.h.general'));
    this.line(`- ${t('lototo.f.installation')}: ${installation || t('lototo.none')}`);
    this.line(`- ${t('lototo.f.target')}: ${target}`);
    this.line(`- ${t('lototo.f.status')}: **${t('lototo.status.concept')}**`);
    this.line(`- ${t('lototo.f.generatedAt')}: ${formatDateTime(doc.generatedAt, t.language, { timeZone: this.timeZone })}`);
    this.line(`- ${t('lototo.f.inputHash')}: \`${doc.inputHash}\``);
    if (doc.outputHash) this.line(`- ${t('lototo.f.outputHash')}: \`${doc.outputHash}\``);
    if (doc.appVersion) this.line(`- ${t('lototo.madeWith', { version: doc.appVersion })}`);
  }

  drawings() {
    const { doc, t } = this;
    const none = t('lototo.none');
    this.heading(t('lototo.h.drawings'));
    for (const d of doc.drawings) {
      const drawing = t('lototo.drawing', {
        number: d.number ?? d.id,
        revision: d.revision || none,
        revisionDate: d.revisionDate ? this.date(d.revisionDate) : none,
        verifiedBy: d.asBuiltVerifiedBy || none,
        verifiedOn: d.asBuiltVerifiedOn ? this.date(d.asBuiltVerifiedOn) : none,
      });
      const file = d.file
        ? `; ${t(d.file.included ? 'lototo.drawingFile' : 'lototo.drawingFile.notIncluded', { name: d.file.name, sha256: d.file.sha256 })}`
        : '';
      const dexpi = d.dexpi
        ? `; ${t(d.dexpi.included ? 'lototo.dexpiFile' : 'lototo.dexpiFile.notIncluded', { name: d.dexpi.name, sha256: d.dexpi.sha256 })}`
        : '';
      this.line(`- ${drawing}${file}${dexpi}`);
    }
    if (doc.drawings.length === 0) this.line(`- ${none}`);
  }

  layers() {
    const { doc, t } = this;
    const used = doc.layers.used.map((id) => t(`term.layer.${id}`)).join(', ');
    const notIncluded = doc.layers.notIncluded
      .map((l) => t(l.present ? 'lototo.layer.presentNotUsed' : 'lototo.layer.notPresent', { layer: t(`term.layer.${l.id}`) }))
      .join(', ');
    this.heading(t('lototo.h.layers'));
    this.line(t('lototo.layers.used', { layers: used }));
    this.line('');
    this.line(t('lototo.layers.notIncluded', { layers: notIncluded }));
  }

  issues() {
    const { doc, t } = this;
    this.heading(t('lototo.h.issues'));
    if (doc.issueGroups.length === 0) {
      this.line(t('lototo.issues.none'));
      return;
    }
    for (const group of doc.issueGroups) {
      this.line(`- ${this.issueText(group.main)}`);
      if (group.related.length > 0) {
        this.line(`  - ${t('lototo.issues.related')}`);
        for (const related of group.related) this.line(`    - ${this.issueText(related)}`);
      }
    }
    if (doc.issueGroups.some((g) => [g.main, ...g.related].some((i) => i.severity === 'warning'))) {
      this.line('');
      this.line(`_${t('lototo.issues.acknowledge')}_`);
    }
  }

  // Isolation valves whose type was derived from DEXPI, one tick box each (CLAUDE.md step 7).
  dexpiValves() {
    const { doc, t } = this;
    if (!doc.dexpiValves?.length) return;
    this.heading(`⚠ ${t('lototo.h.dexpiValves')}`);
    this.line(t('lototo.dexpiValves.note'));
    this.line('');
    for (const valve of doc.dexpiValves) this.line(`- [ ] ${this.dexpiValveText(valve)}`);
  }

  dexpiValveText(valve) {
    const { t } = this;
    return t('lototo.dexpiValves.item', { valve: this.label(valve.id), type: t(`term.valveType.${valve.type}`), sourceType: valve.sourceType ?? t('lototo.none') });
  }

  additionalEquipment() {
    const { doc, t } = this;
    if (doc.additionalEquipment.length === 0) return;
    this.heading(`⚠ ${t('lototo.h.additionalEquipment')}`);
    for (const e of doc.additionalEquipment) {
      this.line(`- **${t('lototo.additionalEquipment.item', {
        equipment: this.label(e.id),
        type: t(`term.equipmentType.${e.type}`),
        path: this.path(e.path),
      })}**`);
    }
  }

  isolationPoints() {
    const { doc, t } = this;
    this.heading(t('lototo.h.isolationPoints'));
    this.table(
      [t('lototo.col.tag'), t('lototo.col.type'), t('lototo.col.description'), t('lototo.col.action')],
      doc.isolationPoints.map((p) => [
        this.label(p.id),
        this.pointType(p),
        p.description ?? t('lototo.none'),
        t(p.actuated ? 'lototo.action.close-secure-isolate' : `lototo.action.${p.action}`),
      ]),
    );
  }

  energySources() {
    const { doc, t } = this;
    this.heading(t('lototo.h.energy'));
    this.table(
      [t('lototo.col.source'), t('lototo.col.kind'), t('lototo.col.device'), t('lototo.col.feeds')],
      doc.energySources.map((s) => [
        this.label(s.id),
        [t(`term.energyKind.${s.kind}`), s.rating].filter(Boolean).join(', '),
        this.deviceText(s.device),
        s.feeds.map((id) => this.label(id)).join(', '),
      ]),
    );
  }

  sections() {
    const { doc, t } = this;
    this.heading(t('lototo.h.sections'));
    this.line(t('lototo.sections.explanation'));
    this.line('');
    const overrideCells = (list) => list.map((o) => t('lototo.override.cell', { method: o.method }));
    this.table(
      [t('lototo.col.section'), t('lototo.col.members'), t('lototo.col.vents'), t('lototo.col.drains')],
      doc.sections.map((s) => [
        String(s.number),
        this.sectionMembers(s),
        this.cell([
          ...s.vents.map((v) => `${this.label(v.id)} (${t(`term.destination.${v.destination}`)})`),
          ...s.openEnds.map((id) => t('lototo.openEnd', { terminal: this.label(id) })),
          ...overrideCells(s.overrides.noVent),
        ]),
        this.cell([
          ...s.drains.map((d) => `${this.label(d.id)} (${t(`term.destination.${d.destination}`)})`),
          ...overrideCells(s.overrides.noDrain),
        ]),
      ]),
    );
  }

  instruments() {
    const { doc, t } = this;
    if (doc.instruments.length === 0) return;
    this.heading(t('lototo.h.instruments'));
    this.line(`${doc.instruments.map((i) => this.label(i.id)).join(', ')} — ${t('lototo.instruments.note')}`);
  }

  // The try-out step carries a sign-off table; the numbered list continues after it.
  steps() {
    const { doc, t } = this;
    this.heading(t('lototo.h.steps'));
    doc.steps.forEach((step, i) => {
      const n = i + 1;
      if (step.kind !== 'tryOut') {
        this.line(`${n}. ${this.stepText(step)}`);
        return;
      }
      this.line(`${n}. **${this.stepText(step)}**`);
      this.line('');
      this.table(
        [t('lototo.col.nr'), t('lototo.col.energy'), t('lototo.col.check'), t('lototo.col.name'), t('lototo.col.date')],
        step.checks.map((check, j) => [`${n}.${j + 1}`, this.energyText(check.energy), this.checkText(check), ' ', ' ']),
      );
      this.line('');
    });
  }

  energyText(energy) {
    const { t } = this;
    return t.has(`term.energyKind.${energy}`) ? t(`term.energyKind.${energy}`) : t(`term.tryOutEnergy.${energy}`);
  }

  checkText(check) {
    const { t } = this;
    switch (check.check) {
      case 'storedEnergy':
        return t('tryOut.storedEnergy', { equipment: this.label(check.equipment) });
      case 'startTest':
        return t(check.motor ? 'tryOut.startTest.motor' : 'tryOut.startTest.other', { equipment: this.label(check.equipment) });
      case 'controlsOff':
        return t('tryOut.controlsOff', { equipment: this.label(check.equipment) });
      case 'voltageTest':
        return t('tryOut.voltageTest', { equipment: this.label(check.equipment) });
      case 'pressure': {
        const vents = this.pressureVents(check);
        return check.gauges.length > 0
          ? t('tryOut.pressure', { section: check.section, gauges: check.gauges.map((id) => this.label(id)).join(', '), vents })
          : t('tryOut.pressure.noGauge', { section: check.section, vents });
      }
      case 'cooled':
        return t('tryOut.cooled', { equipment: check.equipment.map((id) => this.label(id)).join(', ') });
      default:
        throw new Error(`Unknown try-out check: ${check.check}`);
    }
  }

  // How a section's pressure is relieved in the try-out: vents, open ends, alternative methods.
  pressureVents(check) {
    const { t } = this;
    return [
      ...check.vents.map((id) => this.label(id)),
      ...check.openEnds.map((id) => t('lototo.openEnd', { terminal: this.label(id) })),
      ...check.ventOverrides.map((o) => t('lototo.override.cell', { method: o.method })),
    ].join(', ');
  }

  approval() {
    const { t } = this;
    this.heading(t('lototo.h.approval'));
    this.line(t('lototo.approval.text'));
    this.line(t('lototo.approval.sameHashes'));
    this.line('');
    this.line(t('lototo.approval.fields'));
    this.line('');
    this.line(`_${t('lototo.disclaimer')}_`);
  }

  // ---------- text building blocks ----------

  stepText(step) {
    const { t } = this;
    const point = (id) => this.doc.isolationPoints.find((p) => p.id === id);
    const source = (id) => this.doc.energySources.find((s) => s.id === id);
    const sources = (ids) => ids.map((id) => this.sourceText(source(id))).join('; ');
    switch (step.kind) {
      case 'notify':
        return t('step.notify', { target: this.label(this.doc.target.id) });
      case 'stop':
        return t('step.stop', { equipment: this.label(step.equipment) });
      case 'isolateEnergy': {
        const s = source(step.source);
        return t('step.isolateEnergy', {
          source: this.label(s.id), kind: t(`term.energyKind.${s.kind}`), device: this.deviceText(s.device),
        });
      }
      case 'closeValve':
        return t('step.closeValve', { valve: this.label(step.point), type: this.pointType(point(step.point)) });
      case 'closeActuatedValve': {
        const p = point(step.point);
        return t('step.closeActuatedValve', {
          valve: this.label(p.id), type: this.pointType(p), mechanicalLock: p.mechanicalLock, sources: sources(p.actuatorSources),
        });
      }
      case 'blind':
        return t(`step.blind.${point(step.point).type}`, { blind: this.label(step.point) });
      case 'failOpenIsolate': {
        const valve = this.doc.failOpenValves.find((v) => v.id === step.valve);
        return t('step.failOpenIsolate', { valve: this.label(valve.id), sources: sources(valve.energySources) });
      }
      case 'failOpenVerify':
        return t('step.failOpenVerify', { valve: this.label(step.valve) });
      case 'lockAndTag': {
        const devices = step.sources.map((id) => {
          const s = source(id);
          const device = s.device ? [t(`term.isolationDevice.${s.device.type}`), s.device.tag].filter(Boolean).join(' ') : t('lototo.none');
          return `${device} (${this.label(s.id)})`;
        });
        return t('step.lockAndTag', { items: [...step.points.map((id) => this.label(id)), ...devices].join(', ') });
      }
      case 'vent':
        return t('step.vent', { section: step.section, vent: this.label(step.vent), destination: this.destination(step.section, 'vents', step.vent) });
      case 'ventOpenEnd':
        return t('step.ventOpenEnd', { section: step.section, terminal: this.label(step.terminal) });
      case 'ventOverride':
        return t('step.ventOverride', { section: step.section, ...step.override, on: this.date(step.override.on) });
      case 'drain':
        return t('step.drain', { section: step.section, drain: this.label(step.drain), destination: this.destination(step.section, 'drains', step.drain) });
      case 'drainOverride':
        return t('step.drainOverride', { section: step.section, ...step.override, on: this.date(step.override.on) });
      case 'tryOut':
        return t('step.tryOut');
      case 'closeHeaderDrain':
        return t('step.closeHeaderDrain', {
          section: step.section,
          drain: this.label(step.drain),
          destination: this.destination(step.section, 'drains', step.drain),
          vents: step.vents.map((id) => this.ventLabel(step.section, id)).join(', '),
        });
      case 'keepOpen':
        return t(step.exceptHeaderDrains ? 'step.keepOpen.exceptHeaderDrains' : 'step.keepOpen');
      default:
        throw new Error(`Unknown LOTOTO step kind: ${step.kind}`);
    }
  }

  issueText(issue) {
    return `**${this.t(`term.severity.${issue.severity}`)}** — ${this.issueMessage(issue)}`;
  }

  issueMessage(issue) {
    const params = { refs: this.refs(issue.refs) };
    for (const [key, value] of Object.entries(issue.params ?? {})) params[key] = this.param(key, value, issue.code);
    // A schema problem names the place in the file as a JSON pointer, with the property concerned.
    if (issue.code === 'E_SCHEMA') {
      const { path = '', property } = issue.params ?? {};
      params.path = `${path}${property === undefined ? '' : `/${property}`}` || '/';
    }
    // A missing side names the sides of that equipment, looked up in the document's side list
    // (the issue itself is unchanged); without sides, a general example.
    if (issue.code === 'E_SIDE_REQUIRED') params.sides = this.sideChoice(issue.params?.node);
    // Some messages read differently by what they are about (a line, an attachment, an override);
    // only the text differs, the code and parameters stay the same.
    const variant = MESSAGE_VARIANTS[issue.code]?.(issue.params ?? {});
    const key = variant && this.t.has(`issue.${issue.code}.${variant}`) ? `issue.${issue.code}.${variant}` : `issue.${issue.code}`;
    return this.t(key, params);
  }

  param(key, value, code) {
    const { t } = this;
    if (value === null || value === undefined) return t('lototo.none');
    if (key === 'path' && Array.isArray(value)) return this.path(value);
    // Where an untagged item sits: "HV-102 en NRV-101"; parts of one line number are named once.
    if (key === 'between' || key === 'lines') return this.list([...new Set(value.map((id) => this.label(id)))]);
    if (key === 'overrides') return value.map((o) => `${o.method} (${o.by}, ${this.date(o.on)})`).join('; ');
    if (Array.isArray(value)) return value.map((v) => this.param(key, v, code)).join(', ');
    if (typeof value !== 'string') return String(value);
    // A kind of item ("valves") by the name the app shows for it ("Afsluiters en kleppen").
    if ((key === 'collections' || key === 'collection') && t.has(`ui.collection.${value}`)) return t(`ui.collection.${value}`);
    for (const term of CODE_TERM_PARAMS[code]?.[key] ?? TERM_PARAMS[key] ?? []) {
      if (t.has(`term.${term}.${value}`)) return t(`term.${term}.${value}`);
    }
    return Object.hasOwn(this.doc.labels, value) ? this.label(value) : value;
  }

  // Refs that form a section are shown as that section, otherwise as a list of labels.
  refs(refs) {
    const key = refs.join('\u0000');
    const section = this.doc.sections?.find((s) => s.members.join('\u0000') === key);
    if (section) return this.t('lototo.section.ref', { n: section.number, members: this.members(section.members) });
    return refs.map((id) => this.label(id)).join(', ');
  }

  // Section member "<equipment>#<side>" is shown as "<tag> (<side name>)"; an automatic number
  // is marked as not on the drawing, wherever it appears.
  label(id) {
    const [base, side] = id.split('#');
    const name = this.doc.labels[base] ?? base;
    if (this.autoNumbered.has(base)) return this.t('lototo.autoNumber', { id: name });
    return side === undefined ? name : `${name} (${this.sideName(base, side)})`;
  }

  // A known side id has a glossary term; otherwise the side's description, otherwise its id.
  sideName(equipment, side) {
    const { t } = this;
    if (t.has(`term.side.${side}`)) return t(`term.side.${side}`);
    return this.doc.sideDescriptions?.[`${equipment}#${side}`] ?? `${t('term.side')} ${side}`;
  }

  // The sides of one equipment as a choice: "Chamber-1 or Chamber-2". A side with a glossary term
  // is named by it, with its description from the input after it; otherwise its description,
  // otherwise its id. Equipment without sides gets the general example.
  sideChoice(equipment) {
    const { t } = this;
    const prefix = `${equipment}#`;
    const names = Object.entries(this.doc.sideDescriptions ?? {})
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, description]) => {
        const side = key.slice(prefix.length);
        if (!t.has(`term.side.${side}`)) return description || side;
        const term = t(`term.side.${side}`);
        return description ? `${term} (${description})` : term;
      });
    if (names.length === 0) return t('issue.sideExample');
    if (names.length === 1) return names[0];
    return `${names.slice(0, -1).join(', ')} ${t('lototo.or')} ${names.at(-1)}`;
  }

  // Parts of one line number (split by a junction) are named once.
  members(ids) {
    return [...new Set(ids.map((id) => this.label(id)))].join(', ');
  }

  sectionMembers(section) {
    const members = this.members(section.members);
    if (section.boundaries.length === 0) return members;
    const points = this.list(section.boundaries.map((id) => this.label(id)));
    return `${members} (${this.t('lototo.section.between', { points })})`;
  }

  // "A", "A en B", "A, B en C"
  list(items) {
    if (items.length <= 1) return items.join('');
    return `${items.slice(0, -1).join(', ')} ${this.t('lototo.and')} ${items.at(-1)}`;
  }

  date(value) {
    return formatDate(value, this.t.language);
  }

  path(ids) {
    return ids.map((id) => this.label(id)).join(' → ');
  }

  pointType(point) {
    const { t } = this;
    if (point.kind === 'blind') return t(`term.blindType.${point.type}`);
    const type = t(`term.valveType.${point.type}`);
    return point.body ? `${type}, ${t(`term.valveBody.${point.body}`)}` : type;
  }

  deviceText(device) {
    const { t } = this;
    if (!device) return t('lototo.none');
    return [t(`term.isolationDevice.${device.type}`), device.tag, device.location && `(${device.location})`]
      .filter(Boolean)
      .join(' ');
  }

  sourceText(source) {
    return `${this.label(source.id)} (${this.t(`term.energyKind.${source.kind}`)}) — ${this.deviceText(source.device)}`;
  }

  // A vent of a section by id, or an open end to atmosphere (terminal id).
  ventLabel(sectionNumber, id) {
    const section = this.doc.sections.find((s) => s.number === sectionNumber);
    return section.openEnds.includes(id) ? this.t('lototo.openEnd', { terminal: this.label(id) }) : this.label(id);
  }

  destination(sectionNumber, collection, id) {
    const section = this.doc.sections.find((s) => s.number === sectionNumber);
    return this.t(`term.destination.${section[collection].find((x) => x.id === id).destination}`);
  }

  // ---------- Markdown primitives ----------

  heading(text) {
    this.out.push('', `## ${text}`, '');
  }

  line(text) {
    this.out.push(text);
  }

  cell(items) {
    return items.length > 0 ? items.join('; ') : `**${this.t('lototo.none')}**`;
  }

  table(headers, rows) {
    const escape = (s) => String(s).replaceAll('|', '\\|');
    this.out.push(`| ${headers.map(escape).join(' | ')} |`, `|${headers.map(() => '---').join('|')}|`);
    for (const row of rows) this.out.push(`| ${row.map(escape).join(' | ')} |`);
    if (rows.length === 0) this.out.push(`| ${headers.map(() => this.t('lototo.none')).join(' | ')} |`);
  }
}

// Issue parameters that hold enum values, mapped to glossary groups (tried in order).
const TERM_PARAMS = {
  type: ['valveType', 'equipmentType'],
  destination: ['destination'],
  override: ['overrideKind'],
  field: ['field'],
};
// Side messages: a line end (fromSide, toSide), an attachment (side) or a drain/vent override.
const sideVariant = ({ field }) => (field === 'fromSide' || field === 'toSide' ? null : field === 'side' ? 'attachment' : 'override');
const MESSAGE_VARIANTS = { E_SIDE_REQUIRED: sideVariant, E_SIDE_UNKNOWN: sideVariant, E_SIDE_NOT_APPLICABLE: sideVariant };
// Messages that start with the parameter take its sentence-initial form.
const CODE_TERM_PARAMS = {
  E_PID_METADATA_INCOMPLETE: { field: ['fieldSubject'] },
  E_SCHEMA: { keyword: ['schemaKeyword'] },
  E_DEXPI_OPEN_END: { end: ['dexpiEnd'] },
  E_LINE_ENDPOINT_UNKNOWN: { endpoint: ['lineEnd'] },
  E_LINE_ENDPOINT_NOT_A_NODE: { endpoint: ['lineEnd'] },
  I_DEXPI_NOT_IMPORTED: { kind: ['dexpiNotImported'] },
  I_DEXPI_NOT_IMPORTED_NAMED: { kind: ['dexpiNotImported'] },
};
