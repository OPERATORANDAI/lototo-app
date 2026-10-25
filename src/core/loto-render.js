// Renders a LOTO document (src/core/loto.js) as Markdown in the language of the translator.
// Tags, line numbers and other plant data are inserted verbatim and never translated.
// Print/PDF layout follows later; this text form is used for review and tests.

export function renderLotoMarkdown(doc, t) {
  const r = new Renderer(doc, t);
  return r.render();
}

class Renderer {
  constructor(doc, t) {
    this.doc = doc;
    this.t = t;
    this.out = [];
  }

  render() {
    const { doc, t } = this;
    this.line(`# ${t('loto.title', { target: this.label(doc.target.id) })}`);
    this.line(`> **${t('loto.banner.concept')}**`);
    if (doc.refused) this.line(`>\n> **${t('loto.banner.refused')}**`);
    else if (!doc.usable) this.line(`>\n> **${t('loto.banner.unusable')}**`);

    this.general();
    this.drawings();
    this.layers();
    this.issues();
    if (!doc.refused) {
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
    this.heading(t('loto.h.general'));
    this.line(`- ${t('loto.f.installation')}: ${installation || t('loto.none')}`);
    this.line(`- ${t('loto.f.target')}: ${target}`);
    this.line(`- ${t('loto.f.status')}: **${t('loto.status.concept')}**`);
    this.line(`- ${t('loto.f.generatedAt')}: ${doc.generatedAt}`);
    this.line(`- ${t('loto.f.inputHash')}: \`${doc.inputHash}\``);
  }

  drawings() {
    const { doc, t } = this;
    const none = t('loto.none');
    this.heading(t('loto.h.drawings'));
    for (const d of doc.drawings) {
      this.line(`- ${t('loto.drawing', {
        number: d.number ?? d.id,
        revision: d.revision || none,
        revisionDate: d.revisionDate || none,
        verifiedBy: d.asBuiltVerifiedBy || none,
        verifiedOn: d.asBuiltVerifiedOn || none,
      })}`);
    }
    if (doc.drawings.length === 0) this.line(`- ${none}`);
  }

  layers() {
    const { doc, t } = this;
    const used = doc.layers.used.map((id) => t(`term.layer.${id}`)).join(', ');
    const notIncluded = doc.layers.notIncluded
      .map((l) => t(l.present ? 'loto.layer.presentNotUsed' : 'loto.layer.notPresent', { layer: t(`term.layer.${l.id}`) }))
      .join(', ');
    this.heading(t('loto.h.layers'));
    this.line(t('loto.layers.used', { layers: used }));
    this.line('');
    this.line(t('loto.layers.notIncluded', { layers: notIncluded }));
  }

  issues() {
    const { doc, t } = this;
    this.heading(t('loto.h.issues'));
    if (doc.issueGroups.length === 0) {
      this.line(t('loto.issues.none'));
      return;
    }
    for (const group of doc.issueGroups) {
      this.line(`- ${this.issueText(group.main)}`);
      if (group.related.length > 0) {
        this.line(`  - ${t('loto.issues.related')}`);
        for (const related of group.related) this.line(`    - ${this.issueText(related)}`);
      }
    }
    if (doc.issueGroups.some((g) => [g.main, ...g.related].some((i) => i.severity === 'warning'))) {
      this.line('');
      this.line(`_${t('loto.issues.acknowledge')}_`);
    }
  }

  additionalEquipment() {
    const { doc, t } = this;
    if (doc.additionalEquipment.length === 0) return;
    this.heading(`⚠ ${t('loto.h.additionalEquipment')}`);
    for (const e of doc.additionalEquipment) {
      this.line(`- **${t('loto.additionalEquipment.item', {
        equipment: this.label(e.id),
        type: t(`term.equipmentType.${e.type}`),
        path: this.path(e.path),
      })}**`);
    }
  }

  isolationPoints() {
    const { doc, t } = this;
    this.heading(t('loto.h.isolationPoints'));
    this.table(
      [t('loto.col.tag'), t('loto.col.type'), t('loto.col.description'), t('loto.col.action')],
      doc.isolationPoints.map((p) => [
        this.label(p.id),
        this.pointType(p),
        p.description ?? t('loto.none'),
        t(p.actuated ? 'loto.action.close-secure-isolate' : `loto.action.${p.action}`),
      ]),
    );
  }

  energySources() {
    const { doc, t } = this;
    this.heading(t('loto.h.energy'));
    this.table(
      [t('loto.col.source'), t('loto.col.kind'), t('loto.col.device'), t('loto.col.feeds')],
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
    this.heading(t('loto.h.sections'));
    this.line(t('loto.sections.explanation'));
    this.line('');
    const overrideCells = (list) => list.map((o) => t('loto.override.cell', { method: o.method }));
    this.table(
      [t('loto.col.section'), t('loto.col.members'), t('loto.col.vents'), t('loto.col.drains')],
      doc.sections.map((s) => [
        String(s.number),
        this.members(s.members),
        this.cell([
          ...s.vents.map((v) => `${this.label(v.id)} (${t(`term.destination.${v.destination}`)})`),
          ...s.openEnds.map((id) => t('loto.openEnd', { terminal: this.label(id) })),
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
    this.heading(t('loto.h.instruments'));
    this.line(`${doc.instruments.map((i) => this.label(i.id)).join(', ')} — ${t('loto.instruments.note')}`);
  }

  steps() {
    const { doc, t } = this;
    this.heading(t('loto.h.steps'));
    doc.steps.forEach((step, i) => this.line(`${i + 1}. ${this.stepText(step)}`));
  }

  approval() {
    const { t } = this;
    this.heading(t('loto.h.approval'));
    this.line(t('loto.approval.text'));
    this.line('');
    this.line(t('loto.approval.fields'));
    this.line('');
    this.line(`_${t('loto.disclaimer')}_`);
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
          const device = s.device ? [t(`term.isolationDevice.${s.device.type}`), s.device.tag].filter(Boolean).join(' ') : t('loto.none');
          return `${device} (${this.label(s.id)})`;
        });
        return t('step.lockAndTag', { items: [...step.points.map((id) => this.label(id)), ...devices].join(', ') });
      }
      case 'vent':
        return t('step.vent', { section: step.section, vent: this.label(step.vent), destination: this.destination(step.section, 'vents', step.vent) });
      case 'ventOpenEnd':
        return t('step.ventOpenEnd', { section: step.section, terminal: this.label(step.terminal) });
      case 'ventOverride':
        return t('step.ventOverride', { section: step.section, ...step.override });
      case 'drain':
        return t('step.drain', { section: step.section, drain: this.label(step.drain), destination: this.destination(step.section, 'drains', step.drain) });
      case 'drainOverride':
        return t('step.drainOverride', { section: step.section, ...step.override });
      case 'verifyNoStart': {
        const text = t(step.motor ? 'step.verifyNoStart.motor' : 'step.verifyNoStart.other', { equipment: this.label(step.equipment) });
        return step.electrical ? `${text} ${t('step.verifyNoStart.electrical')}` : text;
      }
      case 'verifyPressure':
        return t('step.verifyPressure', { instruments: step.instruments.map((id) => this.label(id)).join(', ') });
      case 'verifyNoFlow':
        return t('step.verifyNoFlow');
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
        throw new Error(`Unknown LOTO step kind: ${step.kind}`);
    }
  }

  issueText(issue) {
    const { t } = this;
    const params = { refs: this.refs(issue.refs) };
    for (const [key, value] of Object.entries(issue.params ?? {})) params[key] = this.param(key, value);
    return `**${t(`term.severity.${issue.severity}`)}** — ${t(`issue.${issue.code}`, params)}`;
  }

  param(key, value) {
    const { t } = this;
    if (value === null || value === undefined) return t('loto.none');
    if (key === 'path') return this.path(value);
    if (key === 'overrides') return value.map((o) => `${o.method} (${o.by}, ${o.on})`).join('; ');
    if (Array.isArray(value)) return value.map((v) => this.param(key, v)).join(', ');
    if (typeof value !== 'string') return String(value);
    for (const term of TERM_PARAMS[key] ?? []) {
      if (t.has(`term.${term}.${value}`)) return t(`term.${term}.${value}`);
    }
    return Object.hasOwn(this.doc.labels, value) ? this.label(value) : value;
  }

  // Refs that form a section are shown as that section, otherwise as a list of labels.
  refs(refs) {
    const key = refs.join('\u0000');
    const section = this.doc.sections?.find((s) => s.members.join('\u0000') === key);
    if (section) return this.t('loto.section.ref', { n: section.number, members: this.members(section.members) });
    return refs.map((id) => this.label(id)).join(', ');
  }

  // Section member "<equipment>#<side>" is shown as "<tag> (side <side>)".
  label(id) {
    const [base, side] = id.split('#');
    const name = this.doc.labels[base] ?? base;
    return side === undefined ? name : `${name} (${this.t('term.side')} ${side})`;
  }

  members(ids) {
    return ids.map((id) => this.label(id)).join(', ');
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
    if (!device) return t('loto.none');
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
    return section.openEnds.includes(id) ? this.t('loto.openEnd', { terminal: this.label(id) }) : this.label(id);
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
    return items.length > 0 ? items.join('; ') : `**${this.t('loto.none')}**`;
  }

  table(headers, rows) {
    const escape = (s) => String(s).replaceAll('|', '\\|');
    this.out.push(`| ${headers.map(escape).join(' | ')} |`, `|${headers.map(() => '---').join('|')}|`);
    for (const row of rows) this.out.push(`| ${row.map(escape).join(' | ')} |`);
    if (rows.length === 0) this.out.push(`| ${headers.map(() => this.t('loto.none')).join(' | ')} |`);
  }
}

// Issue parameters that hold enum values, mapped to glossary groups (tried in order).
const TERM_PARAMS = {
  type: ['valveType', 'equipmentType'],
  destination: ['destination'],
  override: ['overrideKind'],
  field: ['field'],
};
