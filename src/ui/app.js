// Application shell: one screen with a step bar (Documenten → Controleren → LOTOTO maken) and a
// work area of screen height (CLAUDE.md "Interface"). Project data lives only in this page
// (saving follows in step 6) and never leaves the browser; an uploaded drawing is only read here.
import { base64ToBytes, describeUpload, verifyDrawingFiles } from '../core/drawing-file.js';
import {
  COLLECTION_DEFS, EditError, deleteItem, drawingDraft, drawingDraftFor, emptyProject, findItem, isAutoNumbered, newItemId,
  saveItem,
} from '../core/edit.js';
import { projectFindings } from '../core/findings.js';
import { formatDateTime } from '../core/format.js';
import { autoNumberedOf, generateLototo, labelsOf, sideDescriptionsOf } from '../core/lototo.js';
import { lototoCard, warningCount } from '../core/lototo-card.js';
import { renderLototoMarkdown } from '../core/lototo-render.js';
import { itemsOf } from '../core/model.js';
import { outputReadiness } from '../core/readiness.js';
import { SUPPORTED_LANGUAGES, createTranslator, pickLanguage } from '../i18n/i18n.js';
import { renderCheckView } from './check-view.js';
import { PROJECT_META, renderDetails, renderEditor } from './details.js';
import { highlightFrom, renderDiagram, renderLegend } from './diagram.js';
import { renderDocuments } from './documents.js';
import { h } from './dom.js';
import { renderFindings } from './findings-view.js';
import { createItemForm } from './form.js';
import { icon } from './icons.js';
import { renderLototoCard } from './lototo-card.js';
import { renderChooseEquipment, renderLototoCardStep } from './lototo-step.js';
import { drawingViewer, renderPidEntry } from './pid-entry.js';
import { loadResources } from './resources.js';

const LANGUAGE_KEY = 'lototo.uiLanguage';
// Only used when the texts themselves could not be loaded.
const LOAD_FAILED = 'Laden mislukt / Loading failed';
const STEPS = ['documents', 'check', 'lototo'];

const root = document.getElementById('app');
const translators = {};
let res;
const state = {
  project: null,
  step: 'documents',
  uiLanguage: 'en',
  // null while the drawing files are being checked: readiness is unknown until then.
  fileIssues: null,
  // Upload message on the Documents screen: { kind: 'info' | 'error', text, manual }.
  notice: null,
  // Drawing data on the Documents screen: { mode: 'add' | 'edit', upload, file, viewerUrl,
  // ownsUrl, attachTo, form, focus }.
  pidEntry: null,
  // Step 2: right panel, selected kind and item, item being edited, left view.
  panel: 'findings',
  collection: 'equipment',
  selected: null,
  editing: null,
  checkView: 'schema',
  drawingId: null,
  // Step 3: chosen equipment, language of the LOTOTO, generated document; view 'choose' | 'card'.
  lototo: { target: null, outputLanguage: 'nl', doc: null, view: 'choose', making: false },
};

const tr = (language) => (translators[language] ??= createTranslator({ messages: res.messages[language], glossary: res.glossary, language }));
const ui = () => tr(state.uiLanguage);

const fileInput = h('input', {
  type: 'file', hidden: true,
  onchange: (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) handleFile(file).catch(showFatal);
  },
});

function readLanguage() {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    return SUPPORTED_LANGUAGES.includes(saved) ? saved : null;
  } catch {
    return null;
  }
}

function writeLanguage(language) {
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // Storage may be blocked; the choice then only lasts for this page.
  }
}

function setProject(project) {
  state.project = project;
  // A LOTOTO always reflects the current input: any change sends step 3 back to the choice.
  state.lototo = { ...state.lototo, doc: null, view: 'choose', making: false };
  if (!project.equipment?.some((e) => e.id === state.lototo.target)) state.lototo.target = null;
  if (state.selected && !findItem(project, state.selected)) state.selected = null;
  state.fileIssues = null;
  verifyDrawingFiles(project)
    .then((issues) => {
      if (state.project !== project) return;
      state.fileIssues = issues;
      render();
    })
    .catch(showFatal);
  render();
}

function readiness() {
  return state.fileIssues === null ? null : outputReadiness(state.project, res.schema, { fileIssues: state.fileIssues });
}

// The isolation run per equipment is only redone when the project or the file check changes.
let findingsCache = null;
function findings() {
  if (findingsCache?.project !== state.project || findingsCache.fileIssues !== state.fileIssues) {
    findingsCache = {
      project: state.project,
      fileIssues: state.fileIssues,
      result: projectFindings(state.project, res.schema, { fileIssues: state.fileIssues ?? [] }),
    };
  }
  return findingsCache.result;
}

function go(step) {
  state.step = step;
  render();
}

// Viewer URL of an embedded drawing file, made once per file content.
const drawingUrls = new Map();
function drawingUrl(file) {
  if (typeof file?.data !== 'string') return null;
  if (!drawingUrls.has(file.sha256)) {
    const bytes = base64ToBytes(file.data);
    drawingUrls.set(file.sha256, bytes ? URL.createObjectURL(new Blob([bytes], { type: file.mediaType })) : null);
  }
  return drawingUrls.get(file.sha256);
}

// ---------- drawing data on the Documents screen ----------

async function handleFile(file) {
  const t = ui();
  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch (error) {
    state.notice = { kind: 'error', text: t('ui.upload.readError', { name: file.name, message: error.message }) };
    go('documents');
    return;
  }
  const upload = await describeUpload(file.name, bytes);
  if (upload.kind === 'drawing') {
    startPidEntry(upload, bytes);
  } else {
    state.notice = upload.kind === 'xml'
      ? { kind: 'info', text: t('ui.upload.xml', { name: file.name }), manual: true }
      : { kind: 'error', text: t('ui.upload.unknown', { name: file.name }) };
    closePidEntry();
    go('documents');
  }
}

function drawingForm(draft, attachTo) {
  return createItemForm({
    schema: res.schema, defName: 'drawing', value: draft, project: state.project,
    isNew: attachTo === null, t: ui(), labels: labelsOf(state.project), hidden: ['id'],
    autoId: (d) => newItemId(state.project, 'drawings', d),
  });
}

function startPidEntry(upload = null, bytes = null) {
  closePidEntry();
  const { attachTo, draft } = drawingDraft(state.project, upload);
  const viewerUrl = bytes ? URL.createObjectURL(new Blob([bytes], { type: upload.mediaType })) : null;
  state.pidEntry = { mode: 'add', upload, file: upload?.file ?? null, viewerUrl, ownsUrl: true, attachTo, form: drawingForm(draft, attachTo) };
  state.notice = null;
  go('documents');
}

// Completing an existing drawing, optionally straight to one field (e.g. the missing revision).
function startDrawingEdit(id, field = null) {
  closePidEntry();
  const drawing = findItem(state.project, id)?.item;
  if (!drawing) return;
  state.pidEntry = {
    mode: 'edit', upload: null, file: drawing.file ?? null, viewerUrl: drawingUrl(drawing.file), ownsUrl: false,
    attachTo: id, form: drawingForm(structuredClone(drawing), id), focus: field,
  };
  state.notice = null;
  go('documents');
}

function closePidEntry() {
  if (state.pidEntry?.ownsUrl && state.pidEntry.viewerUrl) URL.revokeObjectURL(state.pidEntry.viewerUrl);
  state.pidEntry = null;
}

function choosePidTarget(attachTo) {
  const entry = state.pidEntry;
  entry.attachTo = attachTo;
  entry.form = drawingForm(drawingDraftFor(state.project, entry.upload, attachTo), attachTo);
  render();
}

function savePidEntry() {
  const { form, attachTo, mode } = state.pidEntry;
  if (!form.check()) return;
  let next;
  try {
    next = saveItem(state.project, 'drawings', form.value(), attachTo);
  } catch (error) {
    if (!(error instanceof EditError)) throw error;
    form.showError(editMessage(error, labelsOf(state.project)));
    return;
  }
  closePidEntry();
  if (mode === 'add') {
    state.step = 'check';
    state.panel = 'details';
    state.collection = 'equipment';
    state.editing = null;
  }
  setProject(next);
}

function applyFix(fix) {
  switch (fix.kind) {
    case 'addPid':
      fileInput.click();
      return;
    case 'fillIn':
    case 'checkNumber':
      startDrawingEdit(fix.drawing, fix.field);
      return;
    case 'replaceFile':
      startDrawingEdit(fix.drawing);
      return;
    case 'addTag':
      editInPanel(fix.collection, fix.item, 'tag');
      return;
    default:
      throw new Error(`Unknown fix: ${fix.kind}`);
  }
}

// ---------- editing in step 2 ----------

function editMessage(error, labels) {
  const t = ui();
  const params = { ...error.params };
  if (params.id) params.id = labels[params.id] ?? params.id;
  if (params.refs) params.refs = params.refs.map((r) => labels[r.id] ?? r.id).join(', ');
  return t(`issue.${error.code}`, params);
}

function defaultsFor(collection) {
  const drawing = state.project.drawings?.[0]?.id;
  const item = drawing && !['drawings', 'energySources'].includes(collection) ? { drawing } : {};
  if (collection === 'instruments') Object.assign(item, { alarms: [], interlocks: [] });
  return item;
}

function editorFor(collection, id, value) {
  const t = ui();
  const labels = labelsOf(state.project);
  const isProject = collection === PROJECT_META;
  const isNew = !isProject && id === null;
  const current = value ?? (isProject ? state.project.project ?? {} : isNew ? defaultsFor(collection) : findItem(state.project, id).item);
  // The id is never typed: it follows the tag; an untagged junction or line gets a marked number.
  const form = createItemForm({
    schema: res.schema, defName: isProject ? 'projectMeta' : COLLECTION_DEFS[collection],
    value: current, project: state.project, isNew, t, labels, hidden: ['id'],
    autoId: isProject ? null : (d) => newItemId(state.project, collection, d),
    idNote: (d) => (isAutoNumbered(collection, d) && d.id ? t('ui.autoNumber.note', { id: d.id }) : null),
  });
  const title = isProject
    ? t('ui.projectMeta')
    : t(isNew ? 'ui.dialog.new' : 'ui.dialog.edit', { collection: t(`ui.collection.${collection}`), item: labels[id] ?? id });
  return { collection, id, isNew, isProject, form, title };
}

function saveEditor(editor, done) {
  if (!editor.form.check()) return;
  try {
    const next = editor.isProject
      ? { ...structuredClone(state.project), project: editor.form.value() }
      : saveItem(state.project, editor.collection, editor.form.value(), editor.isNew ? null : editor.id);
    if (!editor.isProject) state.selected = editor.form.value().id;
    done();
    setProject(next);
  } catch (error) {
    if (!(error instanceof EditError)) throw error;
    editor.form.showError(editMessage(error, labelsOf(state.project)));
  }
}

// In step 2 the form opens in the side panel, so the schema stays in view.
function editInPanel(collection, id, focus = null) {
  state.step = 'check';
  state.panel = 'details';
  state.collection = collection;
  if (id) state.selected = id;
  state.editing = { ...editorFor(collection, id), focus };
  render();
}

// Project data from the menu: a dialog, wherever the user is.
function openProjectDialog() {
  const t = ui();
  const editor = editorFor(PROJECT_META, null);
  const dialog = h('dialog', { class: 'editor' },
    h('form', { onsubmit: (e) => { e.preventDefault(); saveEditor(editor, () => dialog.close()); } },
      h('h2', {}, editor.title),
      editor.form.element,
      h('div', { class: 'dialog-actions' },
        h('button', { type: 'button', class: 'secondary', onclick: () => dialog.close() }, t('ui.cancel')),
        h('button', { type: 'submit' }, t('ui.save')))));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

function removeItem(collection, id) {
  const t = ui();
  const labels = labelsOf(state.project);
  if (!window.confirm(t('ui.confirmDelete', { item: labels[id] ?? id }))) return;
  try {
    setProject(deleteItem(state.project, collection, id));
  } catch (error) {
    if (!(error instanceof EditError)) throw error;
    window.alert(editMessage(error, labels));
  }
}

function selectItem(collection, id) {
  state.collection = collection;
  state.selected = id;
  state.panel = 'details';
  state.editing = null;
  render();
}

function replaceProject(project) {
  if (!window.confirm(ui()('ui.confirmReplace'))) return;
  closePidEntry();
  state.notice = null;
  state.step = 'documents';
  state.selected = null;
  state.editing = null;
  state.checkView = 'schema';
  setProject(project);
}

async function generate(target) {
  const project = state.project;
  state.lototo.making = true;
  render();
  const doc = await generateLototo(project, target, res.schema, { generatedAt: new Date().toISOString() });
  if (state.project !== project) return;
  state.lototo = { ...state.lototo, target, doc, view: 'card', making: false };
  render();
}

// The Markdown export: the same LOTOTO as text, in the language of the LOTOTO.
function downloadMarkdown() {
  const { doc, outputLanguage } = state.lototo;
  const text = renderLototoMarkdown(doc, tr(outputLanguage));
  const name = String(labelsOf(state.project)[doc.target.id] ?? doc.target.id).replace(/[^A-Za-z0-9_.-]+/g, '-');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const link = h('a', { href: url, download: `LOTOTO-${name}.md`, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Open forms are rebuilt in the new language with what has been typed so far.
function setLanguage(language) {
  state.uiLanguage = language;
  writeLanguage(language);
  if (state.pidEntry) state.pidEntry.form = drawingForm(state.pidEntry.form.value(), state.pidEntry.attachTo);
  if (state.editing) state.editing = editorFor(state.editing.collection, state.editing.id, state.editing.form.value());
  render();
}

// ---------- layout ----------

function header(t, ready) {
  const project = state.project.project ?? {};
  const installation = [project.name, project.site].filter(Boolean).join(' · ');
  const stepButton = (step, i) => {
    const current = state.step === step;
    const done = STEPS.indexOf(state.step) > i;
    const locked = step === 'lototo' && !ready;
    return h('li', {},
      h('button', {
        type: 'button', class: current ? 'step current' : done ? 'step done' : 'step',
        'aria-current': current ? 'step' : null, disabled: locked, title: locked ? t('ui.step.locked') : null,
        onclick: () => { closePidEntry(); go(step); },
      }, h('span', { class: 'step-number' }, done ? icon('check', { size: 14 }) : String(i + 1)), t(`ui.step.${step}`)));
  };
  const steps = STEPS.flatMap((step, i) => [
    i > 0 ? h('li', { class: 'step-sep', 'aria-hidden': 'true' }, icon('chevron', { size: 16 })) : null,
    stepButton(step, i),
  ]);
  return h('header', { class: 'bar' },
    h('div', { class: 'brand' }, icon('lock', { size: 20 }), t('ui.title')),
    installation ? h('div', { class: 'installation' }, installation) : null,
    h('nav', { class: 'stepper', 'aria-label': t('ui.steps') }, h('ol', {}, steps)),
    h('details', { class: 'menu' },
      h('summary', {}, t('ui.projectMenu')),
      h('div', { class: 'menu-items' },
        h('button', { type: 'button', class: 'secondary', onclick: openProjectDialog }, t('ui.projectMeta')),
        h('button', { type: 'button', class: 'secondary', onclick: () => replaceProject(emptyProject(t('ui.newProjectName'))) }, t('ui.newProject')),
        h('button', { type: 'button', class: 'secondary', onclick: () => replaceProject(structuredClone(res.example)) }, t('ui.loadExample')))),
    h('span', { class: 'badge warn', title: t('ui.notSaved') }, t('ui.notSavedBadge')),
    h('label', { class: 'language' }, t('ui.language'),
      h('select', { onchange: (e) => setLanguage(e.target.value) },
        SUPPORTED_LANGUAGES.map((lang) => h('option', { value: lang, selected: lang === state.uiLanguage }, lang.toUpperCase())))));
}

function noticeBanner(t) {
  const { kind, text, manual } = state.notice;
  return h('div', { class: `banner ${kind}`, role: kind === 'error' ? 'alert' : 'status' },
    icon(kind === 'error' ? 'warning' : 'info'),
    h('span', {}, text),
    h('span', { class: 'grow' }),
    manual ? h('button', { type: 'button', class: 'secondary small', onclick: () => startPidEntry() }, t('ui.pid.manual')) : null,
    h('button', { type: 'button', class: 'secondary small', onclick: () => { state.notice = null; render(); } }, t('ui.close')));
}

function documentsStep(t, labels, ready) {
  if (state.pidEntry) {
    return renderPidEntry({
      project: state.project, t, labels, entry: state.pidEntry,
      onTarget: choosePidTarget,
      onSave: savePidEntry,
      onCancel: () => { closePidEntry(); render(); },
      onOtherFile: () => fileInput.click(),
    });
  }
  const screen = renderDocuments({
    project: state.project, t, labels, readiness: ready,
    onAddPid: () => fileInput.click(),
    onManualPid: () => startPidEntry(),
    onEditDrawing: (id) => startDrawingEdit(id),
    onFix: applyFix,
    onGoToCheck: () => go('check'),
  });
  if (state.notice) screen.querySelector('.work-column').prepend(noticeBanner(t));
  return screen;
}

function checkStep(t, labels, ready) {
  const withFiles = itemsOf(state.project, 'drawings').filter((d) => drawingUrl(d.file));
  const shown = withFiles.find((d) => d.id === state.drawingId) ?? withFiles[0];
  const highlight = highlightFrom(state.lototo.doc);
  const editor = state.editing
    ? renderEditor({
      title: state.editing.title, form: state.editing.form, t,
      onCancel: () => { state.editing = null; render(); },
      onSave: () => saveEditor(state.editing, () => { state.editing = null; }),
    })
    : null;
  return renderCheckView({
    project: state.project, t,
    view: shown ? state.checkView : 'schema',
    onView: (view) => { state.checkView = view; render(); },
    drawingChoice: {
      options: withFiles.map((d) => ({ id: d.id, label: labels[d.id] ?? d.id })),
      current: shown?.id ?? null,
      onChoose: (id) => { state.drawingId = id; render(); },
    },
    schema: renderDiagram({ project: state.project, t, labels, highlight, selected: state.selected, onSelect: selectItem }),
    legend: renderLegend({ t, highlight }),
    viewer: shown ? drawingViewer(shown.file, drawingUrl(shown.file), t) : null,
    panel: state.panel,
    onPanel: (panel) => { state.panel = panel; state.editing = null; render(); },
    panelContent: state.panel === 'details'
      ? renderDetails({
        project: state.project, t, labels, collection: state.collection, selected: state.selected, editor,
        onSelectCollection: (collection) => { state.collection = collection; state.editing = null; render(); },
        onSelectItem: (collection, id) => { state.selected = id; render(); },
        onAdd: (collection) => editInPanel(collection, null),
        onEdit: editInPanel,
        onDelete: removeItem,
        onEditProject: () => editInPanel(PROJECT_META, null),
      })
      : renderFindings({
        findings: findings(), t, labels, sideDescriptions: sideDescriptionsOf(state.project), autoNumbered: autoNumberedOf(state.project),
        onFix: applyFix, onSelect: selectItem,
      }),
    canContinue: ready?.lototo.ready === true,
    onNext: () => go('lototo'),
  });
}

function lototoStep(t, labels) {
  const { doc, target, outputLanguage } = state.lototo;
  if (state.lototo.view === 'card' && doc) {
    const out = tr(outputLanguage);
    const card = lototoCard(doc);
    return renderLototoCardStep({
      t, labels, doc, warnings: warningCount(card),
      made: t('ui.lototo.made', { at: formatDateTime(doc.generatedAt, state.uiLanguage), language: t(`ui.languageName.${outputLanguage}`) }),
      card: renderLototoCard({ doc, card, t: out }),
      onPrint: () => window.print(),
      onMarkdown: downloadMarkdown,
      onOther: () => { state.lototo.view = 'choose'; render(); },
      onToCheck: () => { state.panel = 'findings'; go('check'); },
    });
  }
  const result = findings();
  const chosen = result.equipment.find((e) => e.id === target)?.preview;
  const highlight = chosen
    ? { target, nodes: new Set(chosen.envelope.nodes), lines: new Set(chosen.envelope.lines), points: new Set(chosen.isolationPoints) }
    : null;
  const pick = (id) => { state.lototo = { ...state.lototo, target: id, doc: null }; render(); };
  return renderChooseEquipment({
    t, labels, findings: result, project: state.project, target, outputLanguage, making: state.lototo.making,
    schema: renderDiagram({
      project: state.project, t, labels, highlight, selected: target,
      pickable: new Set(result.equipment.map((e) => e.id)),
      onSelect: (collection, id) => { if (collection === 'equipment') pick(id); },
    }),
    onTarget: pick,
    onLanguage: (language) => { state.lototo.outputLanguage = language; render(); },
    onMake: (id) => { generate(id).catch(showFatal); },
  });
}

function render() {
  try {
    const t = ui();
    const labels = labelsOf(state.project);
    const ready = readiness();
    // Step 3 can only be reached with a ready project (CLAUDE.md "Interface").
    if (state.step === 'lototo' && ready && !ready.lototo.ready) state.step = 'check';
    document.documentElement.lang = state.uiLanguage;
    document.title = t('ui.title');
    const work = state.step === 'check' ? checkStep(t, labels, ready)
      : state.step === 'lototo' ? lototoStep(t, labels)
        : documentsStep(t, labels, ready);
    root.replaceChildren(
      header(t, ready?.lototo.ready === true),
      work,
      h('footer', { class: 'disclaimer' }, t('ui.disclaimer')),
      fileInput);
    if (state.step === 'documents' && state.pidEntry?.focus) {
      state.pidEntry.form.focus(state.pidEntry.focus);
      state.pidEntry.focus = null;
    }
    if (state.step === 'check' && state.editing?.focus) {
      state.editing.form.focus(state.editing.focus);
      state.editing.focus = null;
    }
  } catch (error) {
    showFatal(error);
  }
}

// Never fail silently: any unexpected error is shown on the page.
function showFatal(error) {
  console.error(error);
  const text = res ? ui()('ui.loadError', { message: error.message }) : `${LOAD_FAILED}: ${error.message}`;
  root.replaceChildren(h('p', { class: 'fatal', role: 'alert' }, text));
}

async function main() {
  res = await loadResources();
  state.uiLanguage = readLanguage() ?? pickLanguage(navigator.languages);
  state.lototo.outputLanguage = res.example.project?.outputLanguage ?? state.uiLanguage;
  setProject(structuredClone(res.example));
}

main().catch(showFatal);
