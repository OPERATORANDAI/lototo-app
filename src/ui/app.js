// Application shell: one screen with a step bar (Documenten → Controleren → LOTOTO maken) and a
// work area of screen height (CLAUDE.md "Interface"). Project data lives only in this page
// (saving follows in step 6) and never leaves the browser; an uploaded drawing is only read here.
import { verifyDrawingFiles, describeUpload } from '../core/drawing-file.js';
import {
  COLLECTION_DEFS, EditError, deleteItem, drawingDraft, drawingDraftFor, emptyProject, findItem, saveItem,
} from '../core/edit.js';
import { generateLototo, labelsOf } from '../core/lototo.js';
import { renderLototoMarkdown } from '../core/lototo-render.js';
import { outputReadiness } from '../core/readiness.js';
import { SUPPORTED_LANGUAGES, createTranslator, pickLanguage } from '../i18n/i18n.js';
import { renderCheckView } from './check-view.js';
import { renderChecks } from './checks.js';
import { highlightFrom, renderDiagram } from './diagram.js';
import { renderDocuments } from './documents.js';
import { h } from './dom.js';
import { createItemForm } from './form.js';
import { icon } from './icons.js';
import { renderLototoView } from './lototo-view.js';
import { renderPidEntry } from './pid-entry.js';
import { PROJECT_META, renderRegister } from './register.js';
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
  panel: 'findings',
  collection: 'equipment',
  uiLanguage: 'en',
  // null while the drawing files are being checked: readiness is unknown until then.
  fileIssues: null,
  // Upload message on the Documents screen: { kind: 'info' | 'error', text, manual }.
  notice: null,
  // Open "P&ID toevoegen" entry: { upload, viewerUrl, attachTo, form }.
  pidEntry: null,
  lototo: { target: null, outputLanguage: 'nl', doc: null, text: '' },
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
  state.lototo = { ...state.lototo, doc: null, text: '' };
  if (!project.equipment?.some((e) => e.id === state.lototo.target)) state.lototo.target = null;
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

function go(step) {
  state.step = step;
  render();
}

// ---------- P&ID toevoegen ----------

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
  });
}

function startPidEntry(upload = null, bytes = null) {
  closePidEntry();
  const { attachTo, draft } = drawingDraft(state.project, upload);
  const viewerUrl = bytes ? URL.createObjectURL(new Blob([bytes], { type: upload.mediaType })) : null;
  state.pidEntry = { upload, viewerUrl, attachTo, form: drawingForm(draft, attachTo) };
  state.notice = null;
  go('documents');
}

function closePidEntry() {
  if (state.pidEntry?.viewerUrl) URL.revokeObjectURL(state.pidEntry.viewerUrl);
  state.pidEntry = null;
}

function choosePidTarget(attachTo) {
  const entry = state.pidEntry;
  entry.attachTo = attachTo;
  entry.form = drawingForm(drawingDraftFor(state.project, entry.upload, attachTo), attachTo);
  render();
}

function savePidEntry() {
  const { form, attachTo } = state.pidEntry;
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
  state.step = 'check';
  state.panel = 'details';
  state.collection = 'equipment';
  setProject(next);
}

// ---------- editing ----------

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

function openEditor(collection, id) {
  const t = ui();
  const labels = labelsOf(state.project);
  const isProject = collection === PROJECT_META;
  const isNew = !isProject && id === null;
  const value = isProject ? state.project.project ?? {} : isNew ? defaultsFor(collection) : findItem(state.project, id).item;
  const form = createItemForm({
    schema: res.schema, defName: isProject ? 'projectMeta' : COLLECTION_DEFS[collection],
    value, project: state.project, isNew, t, labels,
  });
  const title = isProject
    ? t('ui.projectMeta')
    : t(isNew ? 'ui.dialog.new' : 'ui.dialog.edit', { collection: t(`ui.collection.${collection}`), item: labels[id] ?? id });

  const save = () => {
    if (!form.check()) return;
    try {
      const next = isProject
        ? { ...structuredClone(state.project), project: form.value() }
        : saveItem(state.project, collection, form.value(), isNew ? null : id);
      dialog.close();
      setProject(next);
    } catch (error) {
      if (!(error instanceof EditError)) throw error;
      form.showError(editMessage(error, labels));
    }
  };
  const dialog = h('dialog', { class: 'editor' },
    h('form', { onsubmit: (e) => { e.preventDefault(); save(); } },
      h('h2', {}, title),
      form.element,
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

function replaceProject(project) {
  if (!window.confirm(ui()('ui.confirmReplace'))) return;
  closePidEntry();
  state.notice = null;
  state.step = 'documents';
  setProject(project);
}

async function generate(target) {
  const doc = await generateLototo(state.project, target, res.schema, { generatedAt: new Date().toISOString() });
  state.lototo = { ...state.lototo, target, doc, text: renderLototoMarkdown(doc, tr(state.lototo.outputLanguage)) };
  render();
}

function setLanguage(language) {
  state.uiLanguage = language;
  writeLanguage(language);
  if (state.pidEntry) state.pidEntry.form = drawingForm(state.pidEntry.form.value(), state.pidEntry.attachTo);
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
        h('button', { type: 'button', class: 'secondary', onclick: () => openEditor(PROJECT_META, null) }, t('ui.projectMeta')),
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
    onEditDrawing: (id) => openEditor('drawings', id),
    onGoToCheck: () => go('check'),
  });
  if (state.notice) screen.querySelector('.work-column').prepend(noticeBanner(t));
  return screen;
}

function checkStep(t, labels, ready) {
  return renderCheckView({
    t, panel: state.panel,
    onPanel: (panel) => { state.panel = panel; render(); },
    diagram: renderDiagram({
      project: state.project, t, labels,
      highlight: highlightFrom(state.lototo.doc),
      onSelect: (collection, id) => openEditor(collection, id),
    }),
    findings: renderChecks({ project: state.project, schema: res.schema, t, labels }),
    details: renderRegister({
      project: state.project, t, labels, collection: state.collection,
      onSelectCollection: (collection) => { state.collection = collection; render(); },
      onAdd: (collection) => openEditor(collection, null),
      onEdit: (collection, id) => openEditor(collection, id),
      onDelete: removeItem,
      onEditProject: () => openEditor(PROJECT_META, null),
    }),
    canContinue: ready?.lototo.ready === true,
    onNext: () => go('lototo'),
  });
}

function lototoStep(t, labels) {
  return h('main', { class: 'work lototo-step' },
    h('section', { class: 'panel scroll' },
      h('div', { class: 'work-title' }, h('h1', {}, t('ui.step.lototo'))),
      renderLototoView({
        project: state.project, t, labels, state: state.lototo,
        onTarget: (target) => { state.lototo = { ...state.lototo, target, doc: null, text: '' }; render(); },
        onOutputLanguage: (language) => {
          state.lototo.outputLanguage = language;
          if (state.lototo.doc) state.lototo.text = renderLototoMarkdown(state.lototo.doc, tr(language));
          render();
        },
        onGenerate: (target) => { generate(target).catch(showFatal); },
      })));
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
