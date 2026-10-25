// Drawing data on the Documents screen, for "P&ID toevoegen" (mode add) and for completing an
// existing drawing (mode edit). With a PDF or image the drawing is shown on the left as an aid;
// nothing is read from it (automatic recognition comes later and will always be followed by a
// check). Without a file the form is shown on its own.
import { h } from './dom.js';
import { icon } from './icons.js';

export function renderPidEntry({ project, t, labels, entry, onTarget, onSave, onCancel, onOtherFile }) {
  const { mode, file } = entry;
  const drawings = project.drawings ?? [];
  const targetChoice = mode === 'add' && file && drawings.length > 0
    ? h('label', { class: 'field' },
      h('span', { class: 'field-label' }, t('ui.pidEntry.target')),
      h('select', { onchange: (e) => onTarget(e.target.value === '' ? null : e.target.value) },
        h('option', { value: '', selected: entry.attachTo === null }, t('ui.pidEntry.newDrawing')),
        drawings.map((d) => h('option', { value: d.id, selected: entry.attachTo === d.id },
          t('ui.pidEntry.existing', { number: labels[d.id] ?? d.id })))))
    : null;

  // The actions stay in view; only the fields scroll.
  const formPanel = h('form', { class: 'panel form-panel', 'aria-labelledby': 'pid-entry-title', onsubmit: (e) => { e.preventDefault(); onSave(); } },
    h('h2', { id: 'pid-entry-title' }, mode === 'edit' ? t('ui.pidEntry.editTitle', { number: labels[entry.attachTo] ?? entry.attachTo }) : t('ui.pidEntry.title')),
    h('p', { class: 'muted small' }, t('ui.pidEntry.intro')),
    h('div', { class: 'scroll form-scroll' },
      targetChoice,
      entry.form.element,
      file ? h('p', { class: 'muted small hash' }, t('ui.pidEntry.fileInfo', { name: file.name, sha256: file.sha256 })) : null),
    h('div', { class: 'dialog-actions' },
      h('button', { type: 'button', class: 'secondary', onclick: onCancel }, t('ui.cancel')),
      h('button', { type: 'submit' }, t(mode === 'edit' ? 'ui.save' : 'ui.pidEntry.save'))));

  const otherFile = h('button', { type: 'button', class: 'secondary small', onclick: onOtherFile },
    t(file ? 'ui.upload.other' : 'ui.upload.attach'));
  let message;
  if (mode === 'add') message = file ? t('ui.upload.drawing', { name: file.name }) : t('ui.pidEntry.noFile');
  else if (!file) message = t('ui.pidEntry.editNoFile');
  else if (!entry.viewerUrl) message = t('ui.pidEntry.fileNotIncluded', { name: file.name });
  else message = t('ui.pidEntry.editWithFile', { name: file.name });

  const banner = h('div', { class: 'banner info', role: 'status' },
    icon('info'), h('span', {}, message), h('span', { class: 'grow' }), mode === 'add' && !file ? null : otherFile);
  return h('main', { class: 'work pid-entry' },
    banner,
    file && entry.viewerUrl
      ? h('div', { class: 'split' }, drawingViewer(file, entry.viewerUrl, t), formPanel)
      : h('div', { class: 'split single' }, formPanel));
}

// The browser's own PDF viewer shows a PDF (with its zoom); an image gets simple zoom buttons.
export function drawingViewer(file, url, t) {
  const title = t('ui.viewer.title', { name: file.name });
  if (file.mediaType === 'application/pdf') {
    return h('section', { class: 'panel viewer' }, h('iframe', { class: 'viewer-frame', src: url, title }));
  }
  let scale = 0;
  const image = h('img', { class: 'viewer-image fit', src: url, alt: title });
  const zoom = (factor) => {
    scale = factor === 0 ? 0 : Math.min(Math.max((scale || 1) * factor, 0.25), 8);
    image.classList.toggle('fit', scale === 0);
    image.style.width = scale === 0 ? '' : `${scale * 100}%`;
  };
  return h('section', { class: 'panel viewer' },
    h('div', { class: 'viewer-tools' },
      h('strong', {}, file.name),
      h('span', { class: 'grow' }),
      h('button', { type: 'button', class: 'secondary small', 'aria-label': t('ui.viewer.zoomOut'), onclick: () => zoom(0.8) }, '−'),
      h('button', { type: 'button', class: 'secondary small', 'aria-label': t('ui.viewer.zoomIn'), onclick: () => zoom(1.25) }, '+'),
      h('button', { type: 'button', class: 'secondary small', onclick: () => zoom(0) }, t('ui.viewer.fit'))),
    h('div', { class: 'viewer-canvas' }, image));
}
