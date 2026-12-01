// Application shell: one screen with a step bar (Documenten → Controleren → LOTOTO maken) and a
// work area of screen height (CLAUDE.md "Interface"). The project is saved in this browser
// (IndexedDB) after every change and can be exported and opened as a JSON file; plant data never
// leaves the browser, and an uploaded drawing is only read here.
import { BRANCH_PROBLEMS, branchAt, convertBranch } from '../core/branch.js';
import { DexpiError } from '../core/dexpi.js';
import { prepareDexpiImport } from '../core/dexpi-import.js';
import { base64ToBytes, describeUpload, verifyDrawingFiles } from '../core/drawing-file.js';
import {
  COLLECTION_DEFS, EditError, deleteItem, drawingDraft, drawingDraftFor, emptyProject, findItem, isAutoNumbered, keepUserType,
  keepUserPlacement, confirmPlacement,
  newItemId, saveItem,
} from '../core/edit.js';
import { projectFindings } from '../core/findings.js';
import { formatBytes, formatDateTime } from '../core/format.js';
import { autoNumberedOf, generateLototo, labelsOf, sideDescriptionsOf } from '../core/lototo.js';
import { lototoCard, warningCount } from '../core/lototo-card.js';
import { formatIssue, renderLototoMarkdown } from '../core/lototo-render.js';
import { NODE_COLLECTIONS, itemsOf } from '../core/model.js';
import {
  ProjectFileError, checkProjectData, hasDrawingData, parseProjectFile, projectFileName, serializeProject,
} from '../core/project-file.js';
import { outputReadiness } from '../core/readiness.js';
import { SUPPORTED_LANGUAGES, createTranslator, pickLanguage } from '../i18n/i18n.js';
import { renderCheckView } from './check-view.js';
import { PROJECT_META, renderDetails, renderEditor } from './details.js';
import { highlightFrom, renderDiagram, renderLegend, resetSchemaViews } from './diagram.js';
import { renderDocuments } from './documents.js';
import { h } from './dom.js';
import { renderFindings } from './findings-view.js';
import { createItemForm } from './form.js';
import { icon } from './icons.js';
import { renderLototoCard } from './lototo-card.js';
import { renderChooseEquipment, renderLototoCardStep } from './lototo-step.js';
import { drawingViewer, renderPidEntry } from './pid-entry.js';
import { loadResources } from './resources.js';
import { startOffline } from './offline.js';
import { isNewerVersion, openProjectStore, statusAfterSaveError } from './storage.js';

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
  // Item the schema zooms to once (display only, never stored).
  schemaFocus: null,
  editing: null,
  checkView: 'schema',
  drawingId: null,
  // Step 3: chosen equipment, language of the LOTOTO, generated document; view 'choose' | 'card'.
  lototo: { target: null, outputLanguage: 'nl', doc: null, view: 'choose', making: false },
};

// Browser storage of the project. status: 'loading' | 'saving' | 'saved' and the problems
// 'unavailable', 'readFailed', 'invalid' (stored project does not open), 'writeFailed', 'conflict'.
// dirty: a change that is not saved yet. stored/problem: the stored project that did not open and why.
const storage = { store: null, status: 'loading', reason: null, dirty: false, stored: null, problem: null };
// No saving at all while one of these lasts; after 'writeFailed' the next change tries again.
const SAVING_STOPPED = new Set(['unavailable', 'readFailed', 'invalid', 'conflict', 'newerVersion']);
const STORAGE_PROBLEMS = new Set([...SAVING_STOPPED, 'writeFailed']);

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

const projectInput = h('input', {
  type: 'file', accept: '.json,application/json', hidden: true,
  onchange: (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) openProjectFile(file).catch(showFatal);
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

function setProject(project, { persist = true, force = false } = {}) {
  state.project = project;
  if (persist) saveProject(project, { force });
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

// ---------- saving, export and import (CLAUDE.md step 6) ----------

// The stored project, or null to start with the example. A stored project that cannot be read or
// does not open is never overwritten without the user choosing so.
async function openStoredProject() {
  try {
    storage.store = await openProjectStore();
  } catch (error) {
    setStorage('unavailable', error.reason);
    return null;
  }
  let record;
  try {
    record = await storage.store.load();
  } catch (error) {
    setStorage('readFailed', error.reason);
    return null;
  }
  if (!record) return null;
  try {
    const project = checkProjectData(record.project, res.schema);
    // Saved by a newer version of the app than this tab runs: shown, never saved over.
    setStorage(isNewerVersion(record) ? 'newerVersion' : 'saved');
    return project;
  } catch (error) {
    if (!(error instanceof ProjectFileError)) throw error;
    storage.stored = record.project;
    storage.problem = projectFileProblem(error, ui()('ui.storage.storedName'), ui());
    setStorage('invalid');
    return null;
  }
}

// Saves run one after another; when changes come in while a save runs, only the latest is saved.
let saving = null;
let pendingSave = null;
function saveProject(project, { force = false } = {}) {
  storage.dirty = true;
  if (!storage.store || SAVING_STOPPED.has(storage.status)) return;
  pendingSave = { project, force: force || pendingSave?.force === true };
  saving ??= (async () => {
    while (pendingSave) {
      const next = pendingSave;
      pendingSave = null;
      setStorage('saving');
      try {
        await storage.store.save(next.project, { force: next.force });
        storage.dirty = pendingSave !== null;
        setStorage('saved');
      } catch (error) {
        pendingSave = null;
        setStorage(statusAfterSaveError(error), error.reason);
      }
    }
    saving = null;
  })();
}

// Updates the status in the header in place; a new problem opens the explanation once.
function setStorage(status, reason = null) {
  const wasProblem = STORAGE_PROBLEMS.has(storage.status);
  storage.status = status;
  storage.reason = reason;
  document.querySelector('.storage-badge')?.replaceWith(storageBadge(ui()));
  if (STORAGE_PROBLEMS.has(status) && !wasProblem && state.project) openStorageDialog();
}

// ---------- offline use and new versions (CLAUDE.md step 8) ----------

let offline = { state: { supported: false, dev: false, devTest: false, active: false, updateReady: false, online: true }, control: null };

function setOffline(next) {
  offline.state = next;
  document.querySelector('.offline-area')?.replaceWith(offlineArea(ui()));
  document.querySelector('header.bar')?.classList.toggle('with-notices', hasNotices());
}

// With a notice in the header it has less room: the CSS then makes the other parts more compact.
const hasNotices = () => offline.state.updateReady || !offline.state.online || offline.state.devTest;

// The header shows a waiting new version (with a button), that the browser is offline and
// whether the app is stored for offline use; never a reassurance that is not true.
function offlineArea(t) {
  const s = offline.state;
  return h('div', { class: 'offline-area' },
    s.updateReady ? h('button', { type: 'button', class: 'badge warn update-button', onclick: requestUpdate }, icon('arrow', { size: 14 }), t('ui.update.available')) : null,
    s.online ? null : h('span', { class: s.active ? 'badge offline' : 'badge bad offline', role: 'status', title: t('ui.offline.title') },
      t(s.active ? 'ui.offline.works' : 'ui.offline.notStored')),
    s.devTest ? h('span', { class: 'badge', title: t('ui.offline.devTestTitle') }, t('ui.offline.devTest')) : null);
}

// Never lose work: with changes that are not saved in this browser yet, the button explains
// instead of reloading.
function requestUpdate() {
  const t = ui();
  if (storage.dirty || saving || pendingSave) {
    showDialog(t('ui.update.title'), [h('p', {}, t('ui.update.unsaved'))], [
      { label: t('ui.menu.export'), secondary: true, onclick: openExportDialog },
    ]);
    return;
  }
  offline.control?.applyUpdate();
}

function storageBadge(t) {
  if (STORAGE_PROBLEMS.has(storage.status)) {
    return h('button', { type: 'button', class: 'badge bad storage-badge', onclick: openStorageDialog },
      icon('warning', { size: 14 }), t('ui.storage.badge.notSaved'));
  }
  return h('span', { class: `badge storage-badge ${storage.status}`, title: t('ui.storage.savedTitle'), role: 'status' },
    t(`ui.storage.badge.${storage.status}`));
}

function openStorageDialog() {
  const t = ui();
  const { status, reason, stored, problem } = storage;
  if (!STORAGE_PROBLEMS.has(status)) return;
  showDialog(t('ui.storage.title'), [
    problem ? h('div', {}, problem.map((line) => h('p', {}, line))) : null,
    h('p', {}, t(`ui.storage.${status}`, { reason: reason ?? t('ui.storage.noReason') })),
  ], [
    stored ? { label: t('ui.storage.exportStored'), secondary: true, onclick: () => downloadText(serializeProject(stored), projectFileName(stored), 'application/json') } : null,
    { label: t('ui.menu.export'), secondary: true, onclick: openExportDialog },
    status === 'conflict' || status === 'newerVersion' ? { label: t('ui.storage.reload'), onclick: () => window.location.reload() } : null,
  ]);
}

function openExportDialog() {
  const t = ui();
  const project = state.project;
  const withDrawing = hasDrawingData(project);
  const omit = h('input', { type: 'checkbox', onchange: () => update() });
  const fileLine = h('p', { class: 'muted' });
  const text = () => serializeProject(project, { omitDrawingFiles: omit.checked });
  const update = () => {
    fileLine.textContent = t('ui.export.file', {
      name: projectFileName(project), size: formatBytes(new Blob([text()]).size, state.uiLanguage),
    });
  };
  update();
  showDialog(t('ui.export.title'), [
    h('p', {}, t('ui.export.text')),
    withDrawing ? h('label', { class: 'check-option' }, omit, h('span', {}, t('ui.export.omitDrawing'),
      h('span', { class: 'small muted block' }, t('ui.export.omitDrawingNote')))) : null,
    fileLine,
  ], [{ label: t('ui.export.button'), onclick: () => downloadText(text(), projectFileName(project), 'application/json') }]);
}

async function openProjectFile(file) {
  const t = ui();
  let project;
  try {
    project = parseProjectFile(await file.text(), res.schema);
  } catch (error) {
    const lines = error instanceof ProjectFileError
      ? projectFileProblem(error, file.name, t)
      : [t('ui.import.readError', { name: file.name, message: error.message })];
    showDialog(t('ui.import.title'), lines.map((line) => h('p', {}, line)), []);
    return;
  }
  if (!replaceProject(project)) return;
  state.notice = { kind: 'info', text: t('ui.import.done', { project: project.project?.name ?? '', name: file.name }) };
  render();
}

// Why a project file (or the stored project) does not open, as lines of text.
function projectFileProblem(error, name, t) {
  if (error.code !== 'schema') return [t(`ui.import.${error.code}`, { name, ...error.params })];
  return [
    t('ui.import.schema', { name }),
    ...error.params.issues.map((issue) => `• ${formatIssue(issue, { labels: {} }, t).message}`),
    error.params.more > 0 ? t('ui.import.more', { n: error.params.more }) : null,
  ].filter(Boolean);
}

// A modal message with a Close button and optional actions: [{ label, onclick, secondary }].
function showDialog(title, body, actions) {
  const t = ui();
  const dialog = h('dialog', { class: 'editor message' },
    h('h2', {}, title),
    body,
    h('div', { class: 'dialog-actions' },
      h('button', { type: 'button', class: 'secondary', onclick: () => dialog.close() }, t('ui.close')),
      actions.filter(Boolean).map((a) => h('button', {
        type: 'button', class: a.secondary ? 'secondary' : null, onclick: () => { dialog.close(); a.onclick(); },
      }, a.label))));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

function downloadText(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = h('a', { href: url, download: name, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
  } else if (upload.kind === 'xml') {
    await readDexpiFile(file.name, bytes);
  } else {
    state.notice = { kind: 'error', text: t('ui.upload.unknown', { name: file.name }) };
    closePidEntry();
    go('documents');
  }
}

// ---------- DEXPI import (CLAUDE.md step 7) ----------

// A DEXPI file is read in only after the user has seen what is recognised and what not. A file
// that cannot be read in is refused with the reason; the project stays as it was.
async function readDexpiFile(name, bytes) {
  const t = ui();
  const base = state.project;
  let plan;
  try {
    plan = await prepareDexpiImport(base, name, bytes);
  } catch (error) {
    if (!(error instanceof DexpiError)) throw error;
    const params = { name, ...error.params, ids: error.params.ids?.join(', '), line: error.params.at?.line, column: error.params.at?.column };
    showDialog(t('ui.dexpi.title', { name }), [h('p', {}, t(`ui.dexpi.${error.code}`, params))], []);
    return;
  }
  showDialog(t('ui.dexpi.title', { name }), dexpiPreview(plan, t), [{
    label: t('ui.dexpi.import'),
    onclick: () => {
      if (state.project !== base) {
        showDialog(t('ui.dexpi.title', { name }), [h('p', {}, t('ui.dexpi.changed'))], []);
        return;
      }
      closePidEntry();
      Object.assign(state, { notice: null, step: 'check', panel: 'findings', editing: null, selected: null, checkView: 'schema' });
      setProject(plan.project);
    },
  }]);
}

// What the import will add, what it recognised, what not, and what is left to do.
function dexpiPreview(plan, t) {
  const { summary } = plan;
  const drawing = plan.project.drawings.find((d) => d.id === summary.drawing.id);
  const labels = labelsOf(plan.project);
  const autoNumbered = autoNumberedOf(plan.project);
  const sideDescriptions = sideDescriptionsOf(plan.project);
  const note = (issue) => h('li', { class: `finding ${issue.severity}` },
    h('strong', {}, `${t(`ui.severity.${issue.severity}`)}: `), formatIssue(issue, { labels, autoNumbered, sideDescriptions }, t).message);
  const notes = drawing.dexpi.notes;
  const attention = notes.filter((n) => n.severity !== 'info');
  const infos = notes.filter((n) => n.severity === 'info');
  const added = Object.entries(summary.added).filter(([, n]) => n > 0)
    .map(([collection, n]) => h('li', {}, `${t(`ui.collection.${collection}`)}: ${n}`));
  const recognised = Object.entries(summary.recognised).map(([kind, classes]) => h('li', {},
    h('strong', {}, `${dexpiKindLabel(kind, t)}: `),
    Object.entries(classes).map(([name, n]) => `${name} ×${n}`).join(', ')));
  const todo = [
    t('ui.dexpi.todo.metadata'),
    summary.openEnds > 0 ? t('ui.dexpi.todo.openEnds', { n: summary.openEnds }) : null,
    summary.untaggedValves > 0 ? t('ui.dexpi.todo.untagged', { n: summary.untaggedValves }) : null,
    summary.derivedValves > 0 ? t('ui.dexpi.todo.derived', { n: summary.derivedValves }) : null,
    t('ui.dexpi.todo.drains'),
  ].filter(Boolean);
  return h('div', { class: 'scroll dialog-scroll dexpi-preview' },
    h('p', {}, h('strong', {}, t('ui.dexpi.drawing', {
      number: summary.drawing.number, revision: summary.drawing.revision ?? t('ui.none'),
      title: summary.drawing.title ? ` — ${summary.drawing.title}` : '',
    })), summary.drawing.numberFromFileName ? h('span', { class: 'from-file-name-note' }, ` ${t('ui.fromFileName')}`) : null),
    summary.origin ? h('p', { class: 'muted small' }, t('ui.dexpi.origin', { system: summary.origin, version: summary.version ?? '?' })) : null,
    h('h3', {}, t('ui.dexpi.added')), h('ul', { class: 'compact-list' }, added),
    h('h3', {}, t('ui.dexpi.recognised')), h('ul', { class: 'compact-list' }, recognised),
    h('h3', {}, t('ui.dexpi.notRecognised')),
    attention.length > 0 ? h('ul', { class: 'findings' }, attention.map(note)) : h('p', { class: 'muted' }, t('ui.dexpi.noNotes')),
    infos.length > 0 ? h('details', { class: 'infos' }, h('summary', {}, t('ui.dexpi.infos', { n: infos.length })), h('ul', { class: 'findings' }, infos.map(note))) : null,
    h('h3', {}, t('ui.dexpi.todo')), h('ul', { class: 'compact-list' }, todo.map((line) => h('li', {}, line))));
}

function dexpiKindLabel(kind, t) {
  const [group, sub] = kind.split(':');
  if (group === 'equipment') return t(`term.equipmentType.${sub}`);
  if (group === 'valve') return t(sub === 'actuated' ? 'ui.dexpi.kind.valveActuated' : 'ui.dexpi.kind.valveManual');
  if (group === 'check' || group === 'safety') return t(`term.valveType.${group}`);
  if (group === 'blind') return t('ui.collection.blinds');
  return t(`ui.dexpi.kind.${group}`);
}

// "Omzetten naar aftap/vent" (decision 2): only on the user's choice, never by the app itself.
function openConvertDialog(valveId) {
  const t = ui();
  const labels = labelsOf(state.project);
  const label = (id) => labels[id] ?? id;
  const branch = branchAt(state.project, valveId);
  const title = t('ui.branch.title', { valve: label(valveId) });
  if (branch.problem) {
    const error = new EditError(BRANCH_PROBLEMS[branch.problem], { id: valveId, ...(branch.refs ? { refs: branch.refs } : {}) });
    showDialog(title, [h('p', {}, editMessage(error, labels))], []);
    return;
  }
  const valve = findItem(state.project, valveId).item;
  const kind = h('select', {}, ['drains', 'vents'].map((c) => h('option', { value: c }, t(`ui.collection.${c}`))));
  const tag = h('input', { type: 'text', value: valve.tag ?? '' });
  const destination = h('select', {},
    h('option', { value: '' }, t('ui.branch.choose')),
    res.schema.$defs.attachmentPoint.properties.destination.enum.map((d) => h('option', { value: d }, t(`term.destination.${d}`))));
  const errors = h('div', { class: 'form-errors', role: 'alert' });
  const dialog = h('dialog', { class: 'editor' },
    h('form', {
      onsubmit: (e) => {
        e.preventDefault();
        if (destination.value === '') {
          errors.textContent = t('ui.branch.destinationRequired');
          return;
        }
        try {
          const result = convertBranch(state.project, valveId, { kind: kind.value, tag: tag.value, destination: destination.value });
          dialog.close();
          Object.assign(state, { collection: kind.value, selected: result.id, editing: null });
          setProject(result.project);
        } catch (error) {
          if (!(error instanceof EditError)) throw error;
          errors.textContent = editMessage(error, labels);
        }
      },
    },
    h('h2', {}, title),
    h('p', {}, t('ui.branch.text', { removed: branch.removed.map(label).join(', '), host: label(branch.host) })),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, t('ui.branch.kind')), kind),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, t('ui.field.tag')), tag),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, t('ui.branch.destination')), destination),
    errors,
    h('div', { class: 'dialog-actions' },
      h('button', { type: 'button', class: 'secondary', onclick: () => dialog.close() }, t('ui.cancel')),
      h('button', { type: 'submit' }, t('ui.branch.button')))));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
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
    case 'chooseConnection':
    case 'chooseSide':
    case 'chooseType':
    case 'checkPlacement': {
      const collection = fix.collection ?? findItem(state.project, fix.item)?.collection;
      if (collection) editInPanel(collection, fix.item, fix.field ?? 'tag');
      return;
    }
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
    const before = editor.isNew || editor.isProject ? null : findItem(state.project, editor.id)?.item;
    const next = editor.isProject
      ? { ...structuredClone(state.project), project: editor.form.value() }
      : saveItem(state.project, editor.collection, keepUserPlacement(before, keepUserType(before, editor.form.value())), editor.isNew ? null : editor.id);
    if (!editor.isProject) state.selected = editor.form.value().id;
    done();
    setProject(next);
  } catch (error) {
    if (!(error instanceof EditError)) throw error;
    editor.form.showError(editMessage(error, labelsOf(state.project)));
  }
}

// An instrument that a DEXPI import moved from a valve, blind or terminal onto a line: the form
// says where it came from and offers to confirm this one location after checking it on site.
// The button names exactly what is confirmed; there is deliberately no "confirm all".
function placementNotice(editor, t, labels) {
  if (editor.collection !== 'instruments' || editor.isNew) return null;
  const item = findItem(state.project, editor.id)?.item;
  if (!item?.placedFromDexpi) return null;
  const name = (id) => labels[id] ?? id;
  const params = { tag: name(item.id), from: name(item.placedFromDexpi.from), line: name(item.attachedTo) };
  return h('div', { class: 'callout warn placement-notice' },
    h('p', {}, t('ui.placement.note', params)),
    h('button', {
      type: 'button', class: 'secondary',
      onclick: () => {
        state.editing = null;
        state.selected = item.id;
        setProject(confirmPlacement(state.project, item.id));
      },
    }, t('ui.placement.confirm', params)));
}

// In step 2 the form opens in the side panel, so the schema stays in view.
function editInPanel(collection, id, focus = null) {
  state.step = 'check';
  state.panel = 'details';
  state.collection = collection;
  if (id) Object.assign(state, { selected: id, schemaFocus: id });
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

// From a finding or the register (not from the schema itself), the schema zooms to the item.
function selectItem(collection, id, { focus = true } = {}) {
  state.collection = collection;
  state.selected = id;
  if (focus) state.schemaFocus = id;
  state.panel = 'details';
  state.editing = null;
  render();
}

// Returns whether the user went ahead. Replacing is the user's choice, also over a stored project
// that could not be read or did not open.
function replaceProject(project) {
  if (!window.confirm(ui()('ui.confirmReplace'))) return false;
  const force = storage.status === 'readFailed' || storage.status === 'invalid';
  if (force) Object.assign(storage, { status: 'saving', stored: null, problem: null });
  closePidEntry();
  state.notice = null;
  state.step = 'documents';
  state.selected = null;
  state.editing = null;
  state.checkView = 'schema';
  resetSchemaViews();
  setProject(project, { force });
  return true;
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
  downloadText(text, `LOTOTO-${name}.md`, 'text/markdown');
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
  return h('header', { class: hasNotices() ? 'bar with-notices' : 'bar' },
    h('div', { class: 'brand' }, icon('lock', { size: 20 }), t('ui.title')),
    installation ? h('div', { class: 'installation' }, installation) : null,
    h('nav', { class: 'stepper', 'aria-label': t('ui.steps') }, h('ol', {}, steps)),
    h('details', { class: 'menu' },
      h('summary', {}, t('ui.projectMenu')),
      h('div', { class: 'menu-items' },
        menuButton(t('ui.projectMeta'), openProjectDialog),
        menuButton(t('ui.menu.export'), openExportDialog),
        menuButton(t('ui.menu.import'), () => projectInput.click()),
        h('hr'),
        menuButton(t('ui.newProject'), () => replaceProject(emptyProject(t('ui.newProjectName')))),
        menuButton(t('ui.loadExample'), () => replaceProject(structuredClone(res.example))))),
    offlineArea(t),
    storageBadge(t),
    h('label', { class: 'language' }, h('span', { class: 'label-text' }, t('ui.language')),
      h('select', { 'aria-label': t('ui.language'), title: t('ui.language'), onchange: (e) => setLanguage(e.target.value) },
        SUPPORTED_LANGUAGES.map((lang) => h('option', { value: lang, selected: lang === state.uiLanguage }, lang.toUpperCase())))));
}

// A menu choice closes the menu first, also when it only opens a dialog.
function menuButton(label, action) {
  return h('button', {
    type: 'button', class: 'secondary',
    onclick: (e) => { e.currentTarget.closest('details').open = false; action(); },
  }, label);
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
      notice: placementNotice(state.editing, t, labels),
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
    schema: renderDiagram({
      project: state.project, t, labels, highlight, selected: state.selected, onSelect: (collection, id) => selectItem(collection, id, { focus: false }),
      viewKey: 'check', focus: takeSchemaFocus(),
    }),
    legend: renderLegend({ t, highlight }),
    viewer: shown ? drawingViewer(shown.file, drawingUrl(shown.file), t) : null,
    panel: state.panel,
    onPanel: (panel) => { state.panel = panel; state.editing = null; render(); },
    panelContent: state.panel === 'details'
      ? renderDetails({
        project: state.project, t, labels, collection: state.collection, selected: state.selected, editor,
        onSelectCollection: (collection) => { state.collection = collection; state.editing = null; render(); },
        onSelectItem: (collection, id) => { state.selected = id; state.schemaFocus = id; render(); },
        onAdd: (collection) => editInPanel(collection, null),
        onEdit: editInPanel,
        onDelete: removeItem,
        onEditProject: () => editInPanel(PROJECT_META, null),
        // A valve in a branch that may be a drain or vent (decision 2); a branch that still has
        // something on it shows why it cannot be converted yet.
        convertible: (id) => ['ok', 'inUse'].includes(branchAt(state.project, id).problem ?? 'ok'),
        onConvert: openConvertDialog,
      })
      : renderFindings({
        findings: findings(), t, labels, sideDescriptions: sideDescriptionsOf(state.project), autoNumbered: autoNumberedOf(state.project),
        imports: itemsOf(state.project, 'drawings').filter((d) => d.dexpi)
          .map((d) => ({ id: d.id, number: labels[d.id] ?? d.id, name: d.dexpi.file.name, notes: d.dexpi.notes })),
        onFix: applyFix, onSelect: selectItem, onShow: showInSchema,
        drawn: drawnIds(state.project),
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
      project: state.project, t, labels, highlight, selected: target, viewKey: 'lototo',
      pickable: new Set(result.equipment.map((e) => e.id)),
      onSelect: (collection, id) => { if (collection === 'equipment') pick(id); },
    }),
    onTarget: pick,
    onLanguage: (language) => { state.lototo.outputLanguage = language; render(); },
    onMake: (id) => { generate(id).catch(showFatal); },
  });
}

// "Toon in schema" at a finding: the schema zooms and pans to the item and rings it; the
// findings stay in view.
function showInSchema(id) {
  state.selected = id;
  state.schemaFocus = id;
  render();
}

// Ids drawn in the schema (nodes and lines), for "Toon in schema".
function drawnIds(project) {
  return new Set([...Object.keys(NODE_COLLECTIONS).flatMap((c) => itemsOf(project, c)), ...itemsOf(project, 'lines')].map((i) => i.id));
}

// The item to zoom to, once; a drain, vent or instrument is not drawn, so the schema goes to
// what it is attached to.
function takeSchemaFocus() {
  const id = state.schemaFocus;
  state.schemaFocus = null;
  return findItem(state.project, id)?.item.attachedTo ?? id;
}

let renderedStep = null;
function render() {
  try {
    // A schema opens fitted each time its step is opened (the zoom is display only).
    if (state.step !== renderedStep) resetSchemaViews();
    renderedStep = state.step;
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
      fileInput,
      projectInput);
    if (state.step === 'documents' && state.pidEntry?.focus) {
      state.pidEntry.form.focus(state.pidEntry.focus);
      state.pidEntry.focus = null;
    }
    if (state.step === 'check' && state.editing?.focus) {
      state.editing.form.focus(state.editing.focus);
      state.editing.focus = null;
      // A notice above the fields (e.g. where a moved instrument came from) stays readable.
      document.querySelector('.panel-editor .placement-notice')?.scrollIntoView({ block: 'start' });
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
  // The example is saved straight away when nothing is stored yet; a stored project that did
  // not open stays as it is.
  const stored = await openStoredProject();
  setProject(stored ?? structuredClone(res.example), { persist: stored === null && storage.status === 'loading' });
  if (STORAGE_PROBLEMS.has(storage.status)) openStorageDialog();
  offline.control = startOffline({ onChange: setOffline });
  setOffline(offline.control.state());
}

// Leaving the page with a change that is not saved asks first (the browser's own question).
window.addEventListener('beforeunload', (event) => {
  if (storage.dirty) event.preventDefault();
});

main().catch(showFatal);
