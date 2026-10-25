// "P&ID toevoegen" with a PDF or image: the drawing on the left as an aid, the drawing data on the
// right. Without a file the same form is shown on its own. The file is only shown here; nothing
// is read from it (automatic recognition comes later and will always be followed by a check).
import { h } from './dom.js';
import { icon } from './icons.js';

export function renderPidEntry({ project, t, labels, entry, onTarget, onSave, onCancel, onOtherFile }) {
  const file = entry.upload?.file ?? null;
  const drawings = project.drawings ?? [];
  const targetChoice = file && drawings.length > 0
    ? h('label', { class: 'field' },
      h('span', { class: 'field-label' }, t('ui.pidEntry.target')),
      h('select', { onchange: (e) => onTarget(e.target.value === '' ? null : e.target.value) },
        h('option', { value: '', selected: entry.attachTo === null }, t('ui.pidEntry.newDrawing')),
        drawings.map((d) => h('option', { value: d.id, selected: entry.attachTo === d.id },
          t('ui.pidEntry.existing', { number: labels[d.id] ?? d.id })))))
    : null;

  // The actions stay in view; only the fields scroll.
  const formPanel = h('form', { class: 'panel form-panel', 'aria-labelledby': 'pid-entry-title', onsubmit: (e) => { e.preventDefault(); onSave(); } },
    h('h2', { id: 'pid-entry-title' }, t('ui.pidEntry.title')),
    h('p', { class: 'muted small' }, t('ui.pidEntry.intro')),
    h('div', { class: 'scroll form-scroll' },
      targetChoice,
      entry.form.element,
      file ? h('p', { class: 'muted small hash' }, t('ui.pidEntry.fileInfo', { name: file.name, sha256: file.sha256 })) : null),
    h('div', { class: 'dialog-actions' },
      h('button', { type: 'button', class: 'secondary', onclick: onCancel }, t('ui.cancel')),
      h('button', { type: 'submit' }, t('ui.pidEntry.save'))));

  if (!file) {
    return h('main', { class: 'work pid-entry' },
      h('div', { class: 'banner info', role: 'status' }, icon('info'), h('span', {}, t('ui.pidEntry.noFile'))),
      h('div', { class: 'split single' }, formPanel));
  }
  return h('main', { class: 'work pid-entry' },
    h('div', { class: 'banner info', role: 'status' },
      icon('info'),
      h('span', {}, t('ui.upload.drawing', { name: file.name })),
      h('span', { class: 'grow' }),
      h('button', { type: 'button', class: 'secondary small', onclick: onOtherFile }, t('ui.upload.other'))),
    h('div', { class: 'split' }, viewer(file, entry.viewerUrl, t), formPanel));
}

// The browser's own PDF viewer shows a PDF (with its zoom); an image gets simple zoom buttons.
function viewer(file, url, t) {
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
