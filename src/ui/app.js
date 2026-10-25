// Application shell: state, tabs, and the wiring of tag register, diagram, checks and LOTOTO.
// Project data lives only in this page (saving follows in step 6) and never leaves the browser.
import { COLLECTION_DEFS, EditError, deleteItem, emptyProject, findItem, saveItem } from '../core/edit.js';
import { generateLototo, labelsOf } from '../core/lototo.js';
import { renderLototoMarkdown } from '../core/lototo-render.js';
import { SUPPORTED_LANGUAGES, createTranslator, pickLanguage } from '../i18n/i18n.js';
import { renderChecks } from './checks.js';
import { highlightFrom, renderDiagram } from './diagram.js';
import { h } from './dom.js';
import { createItemForm } from './form.js';
import { renderLototoView } from './lototo-view.js';
import { PROJECT_META, renderRegister } from './register.js';
import { loadResources } from './resources.js';

const LANGUAGE_KEY = 'lototo.uiLanguage';
// Only used when the texts themselves could not be loaded.
const LOAD_FAILED = 'Laden mislukt / Loading failed';

const root = document.getElementById('app');
const translators = {};
let res;
const state = {
  project: null,
  view: 'register',
  collection: 'equipment',
  uiLanguage: 'en',
  lototo: { target: null, outputLanguage: 'nl', doc: null, text: '' },
};

const tr = (language) => (translators[language] ??= createTranslator({ messages: res.messages[language], glossary: res.glossary, language }));
const ui = () => tr(state.uiLanguage);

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
  render();
}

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

async function generate(target) {
  const doc = await generateLototo(state.project, target, res.schema, { generatedAt: new Date().toISOString() });
  state.lototo = { ...state.lototo, target, doc, text: renderLototoMarkdown(doc, tr(state.lototo.outputLanguage)) };
  render();
}

function replaceProject(project) {
  if (window.confirm(ui()('ui.confirmReplace'))) setProject(project);
}

function header(t) {
  return h('header', { class: 'top' },
    h('div', {}, h('h1', {}, t('ui.title')), h('p', { class: 'subtitle' }, t('ui.subtitle'))),
    h('div', { class: 'top-actions' },
      h('button', { type: 'button', class: 'secondary', onclick: () => replaceProject(emptyProject(t('ui.newProjectName'))) }, t('ui.newProject')),
      h('button', { type: 'button', class: 'secondary', onclick: () => replaceProject(structuredClone(res.example)) }, t('ui.loadExample')),
      h('label', {}, `${t('ui.language')} `,
        h('select', { onchange: (e) => { state.uiLanguage = e.target.value; writeLanguage(e.target.value); render(); } },
          SUPPORTED_LANGUAGES.map((lang) => h('option', { value: lang, selected: lang === state.uiLanguage }, lang.toUpperCase()))))));
}

function tabs(t) {
  return h('nav', { class: 'tabs', role: 'tablist' }, ['register', 'diagram', 'lototo'].map((view) => h('button', {
    type: 'button', role: 'tab', class: view === state.view ? 'tab active' : 'tab', 'aria-selected': String(view === state.view),
    onclick: () => { state.view = view; render(); },
  }, t(`ui.tab.${view}`))));
}

function view(t, labels) {
  switch (state.view) {
    case 'diagram':
      return renderDiagram({
        project: state.project, t, labels,
        highlight: highlightFrom(state.lototo.doc),
        onSelect: (collection, id) => openEditor(collection, id),
      });
    case 'lototo':
      return renderLototoView({
        project: state.project, t, labels, state: state.lototo,
        onTarget: (target) => { state.lototo = { ...state.lototo, target, doc: null, text: '' }; render(); },
        onOutputLanguage: (language) => {
          state.lototo.outputLanguage = language;
          if (state.lototo.doc) state.lototo.text = renderLototoMarkdown(state.lototo.doc, tr(language));
          render();
        },
        onGenerate: (target) => { generate(target).catch(showFatal); },
      });
    default:
      return renderRegister({
        project: state.project, t, labels, collection: state.collection,
        onSelectCollection: (collection) => { state.collection = collection; render(); },
        onAdd: (collection) => openEditor(collection, null),
        onEdit: (collection, id) => openEditor(collection, id),
        onDelete: removeItem,
        onEditProject: () => openEditor(PROJECT_META, null),
      });
  }
}

function render() {
  try {
    const t = ui();
    const labels = labelsOf(state.project);
    document.documentElement.lang = state.uiLanguage;
    document.title = t('ui.title');
    root.replaceChildren(
      header(t),
      h('p', { class: 'disclaimer' }, t('ui.disclaimer')),
      h('p', { class: 'notice' }, t('ui.notSaved')),
      h('div', { class: 'layout' },
        h('main', {}, tabs(t), view(t, labels)),
        renderChecks({ project: state.project, schema: res.schema, t, labels })));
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
  state.project = structuredClone(res.example);
  state.lototo.outputLanguage = state.project.project?.outputLanguage ?? state.uiLanguage;
  render();
}

main().catch(showFatal);
