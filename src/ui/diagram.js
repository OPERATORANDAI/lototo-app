// Schema of the P&ID topology as SVG, with automatic layout and recognisable symbols (pump,
// vessel, heat exchanger, valve, check valve, connection to outside). It is a view for checking
// the entered connections, not a drawing tool: the real P&ID remains the reference.
// It opens fitted to its panel and can be zoomed and panned (src/ui/viewport.js): wheel around the
// pointer, dragging, pinching, the buttons and the keys + - 0 1 and the arrows. The view is display
// only and is never stored in the project. A selected item is ringed; a generated LOTOTO is
// highlighted, and its isolation points stay marked at every zoom level.
// pickable: ids that can be chosen (step 3: equipment), shown with a dashed outline.
// viewKey: the view is kept per key (step) while the app re-renders; focus: id of an item to zoom
// and pan to once (after clicking a finding or a fix button).
import { findItem, isAutoNumbered } from '../core/edit.js';
import { h, svg } from './dom.js';
import { layoutProject } from './layout.js';
import {
  LABEL_MIN_SCALE, ZOOM_STEP, centreOn, fitView, focusView, itemBox, markerScale, panBy, scaleLimits, zoomAt,
} from './viewport.js';

// Per view key: { view, fitted, size }. fitted: the user has not zoomed or panned since the
// schema was opened, so it is fitted again when the panel changes size.
const views = new Map();

// Every schema opens fitted again (another step, another project).
export function resetSchemaViews() {
  views.clear();
}

const ACTUATED = new Set(['control', 'on-off']);
const ROTATING = new Set(['pump', 'compressor', 'fan']);
const UPRIGHT = new Set(['vessel', 'tank', 'column', 'reactor', 'filter']);

export function renderDiagram({ project, t, labels, highlight, selected, onSelect, pickable = null, viewKey = 'default', focus = null }) {
  const layout = layoutProject(project);
  if (layout.nodes.length === 0) return h('p', { class: 'muted empty-schema' }, t('ui.diagram.empty'));

  const select = (id) => {
    const found = findItem(project, id);
    if (found) onSelect(found.collection, id);
  };
  const activate = (id) => (pickable && !pickable.has(id) ? {} : {
    tabindex: 0, role: 'button',
    onclick: () => select(id),
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(id); } },
  });

  // Untagged junctions and lines are shown by their automatic number, marked in the tooltip.
  const title = (id) => {
    const found = findItem(project, id);
    const label = labels[id] ?? id;
    return found && isAutoNumbered(found.collection, found.item) ? `${label} (${t('ui.autoNumber')})` : label;
  };
  const lines = layout.lines.map((l) => {
    const d = `M${l.points.map(([x, y]) => `${x},${y}`).join(' L')}`;
    const classes = ['pipe', highlight?.lines.has(l.id) ? 'envelope' : '', selected === l.id ? 'selected' : ''].filter(Boolean).join(' ');
    return svg('g', { class: classes, ...activate(l.id) },
      svg('title', {}, title(l.id)),
      svg('path', { class: 'hit', d }),
      svg('path', { class: 'pipe-line', d }));
  });
  const nodes = layout.nodes.map((n) => {
    const item = findItem(project, n.id)?.item ?? {};
    // An open end whose connection is not known (from an import) stands out until it is chosen.
    const classes = ['node', n.kind, item.type ?? '', n.kind === 'terminal' && item.kind === 'unknown' ? 'unknown-end' : '',
      highlight?.nodes.has(n.id) ? 'envelope' : '', highlight?.points.has(n.id) ? 'point' : '', selected === n.id ? 'selected' : '',
      pickable?.has(n.id) ? 'pickable' : '']
      .filter(Boolean).join(' ');
    const { shape, labelY } = symbol(n.kind, item);
    return svg('g', { class: classes, transform: `translate(${n.x} ${n.y})`, ...activate(n.id) },
      svg('title', {}, title(n.id)),
      selected === n.id ? svg('circle', { class: 'ring', r: 34 }) : null,
      // A dashed outline that follows the symbol, so it never runs through the tag.
      pickable?.has(n.id) ? svg('g', { class: 'pick', transform: 'scale(1.15)' }, symbol(n.kind, item).shape) : null,
      shape,
      // Shown when zoomed out, growing so that an isolation point never disappears.
      highlight?.points.has(n.id) ? svg('g', { class: 'point-mark' }, svg('circle', { class: 'mark', r: 15 })) : null,
      svg('text', { class: n.kind === 'equipment' ? 'tag strong' : 'tag', y: labelY, 'text-anchor': 'middle' }, labels[n.id] ?? n.id));
  });

  const content = svg('g', { class: 'viewport' }, svg('g', {}, lines), svg('g', {}, nodes));
  const schema = svg('svg', { class: pickable ? 'schema picking' : 'schema', role: 'group', 'aria-label': t('ui.diagram.label') }, content);
  return zoomable({ schema, content, layout, t, viewKey, focus });
}

// ---------- zoom and pan ----------

function zoomable({ schema, content, layout, t, viewKey, focus }) {
  const size = { width: layout.width, height: layout.height };
  const entry = views.get(viewKey) ?? { view: null, fitted: true, size: null, layout: null };
  views.set(viewKey, entry);
  // Another layout size (an import, other connections): open fitted again.
  if (entry.layout?.width !== size.width || entry.layout?.height !== size.height) Object.assign(entry, { view: null, fitted: true, layout: size });
  const percent = h('span', { class: 'zoom-percent', 'aria-live': 'polite' });
  const marks = [...content.querySelectorAll('.point-mark')];

  const limits = () => scaleLimits(size, entry.size);
  const show = (view, { fitted = false } = {}) => {
    entry.view = view;
    entry.fitted = fitted;
    content.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.scale})`);
    const k = markerScale(view.scale);
    schema.classList.toggle('far', view.scale < LABEL_MIN_SCALE);
    schema.classList.toggle('zoomed-out', k > 1);
    for (const m of marks) m.setAttribute('transform', `scale(${k})`);
    percent.textContent = `${Math.round(view.scale * 100)}%`;
    wrapper.classList.add('ready');
  };
  const ready = () => entry.size && entry.view;
  const fit = () => show(fitView(size, entry.size), { fitted: true });
  const middle = () => ({ x: entry.size.width / 2, y: entry.size.height / 2 });
  const zoom = (factor, point = middle()) => show(zoomAt(entry.view, factor, point, limits()));
  const actual = () => {
    const { view } = entry;
    const centre = { x: (entry.size.width / 2 - view.x) / view.scale, y: (entry.size.height / 2 - view.y) / view.scale };
    show(centreOn(centre, 1, entry.size));
  };
  const button = (label, text, onclick) => h('button', {
    type: 'button', class: 'secondary zoom-button', title: label, 'aria-label': label, onclick: () => { if (ready()) onclick(); },
  }, text);

  const wrapper = h('div', {
    class: 'schema-zoom', tabindex: 0, role: 'region', 'aria-label': t('ui.zoom.region'),
    onkeydown: (e) => {
      if (!ready() || e.ctrlKey || e.metaKey || e.altKey) return;
      const pan = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
      if (e.key === '+' || e.key === '=') zoom(ZOOM_STEP);
      else if (e.key === '-' || e.key === '_') zoom(1 / ZOOM_STEP);
      else if (e.key === '0') fit();
      else if (e.key === '1') actual();
      else if (pan && e.target === wrapper) show(panBy(entry.view, ...pan));
      else return;
      e.preventDefault();
    },
  },
  schema,
  h('div', { class: 'zoom-controls' },
    button(t('ui.zoom.in'), '+', () => zoom(ZOOM_STEP)),
    button(t('ui.zoom.out'), '−', () => zoom(1 / ZOOM_STEP)),
    button(t('ui.zoom.fit'), t('ui.zoom.fitShort'), fit),
    button(t('ui.zoom.actual'), '100%', actual),
    percent));

  if (entry.view) show(entry.view, { fitted: entry.fitted });
  const point = (e) => {
    const r = schema.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  schema.addEventListener('wheel', (e) => {
    if (!ready()) return;
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoom(Math.exp(-delta * 0.0015), point(e));
  }, { passive: false });

  // Dragging pans; a drag does not count as a click on the item under the pointer. Two fingers
  // pinch to zoom around their midpoint.
  const pointers = new Map();
  let dragged = false;
  let pinch = null;
  schema.addEventListener('pointerdown', (e) => {
    if (!ready() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pointers.set(e.pointerId, point(e));
    if (pointers.size === 1) dragged = false;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) };
    }
  });
  schema.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const now = point(e);
    if (pinch && pointers.size === 2) {
      pointers.set(e.pointerId, now);
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.distance > 0) zoom(distance / pinch.distance, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      pinch.distance = distance;
      dragged = true;
      return;
    }
    if (!dragged && Math.hypot(now.x - last.x, now.y - last.y) < 4) return;
    if (!dragged) {
      schema.setPointerCapture(e.pointerId);
      schema.classList.add('panning');
    }
    dragged = true;
    show(panBy(entry.view, now.x - last.x, now.y - last.y));
    pointers.set(e.pointerId, now);
  });
  const release = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) schema.classList.remove('panning');
  };
  schema.addEventListener('pointerup', release);
  schema.addEventListener('pointercancel', release);
  schema.addEventListener('click', (e) => {
    if (!dragged) return;
    dragged = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);

  // The size is known once the schema is on the page; a fitted schema fits again on resize.
  let pendingFocus = focus;
  const observer = new ResizeObserver(() => {
    if (!wrapper.isConnected) { observer.disconnect(); return; }
    const width = schema.clientWidth;
    const height = schema.clientHeight;
    if (!(width > 0 && height > 0)) return;
    const previous = entry.size;
    const changed = !previous || previous.width !== width || previous.height !== height;
    entry.size = { width, height };
    if (!entry.view || (entry.fitted && changed)) fit();
    else if (changed) {
      // The panel changed size (e.g. the side panel widened): keep what was in the middle there.
      const { view } = entry;
      const centre = { x: (previous.width / 2 - view.x) / view.scale, y: (previous.height / 2 - view.y) / view.scale };
      show(centreOn(centre, view.scale, entry.size));
    } else show(entry.view, { fitted: entry.fitted });
    if (pendingFocus) {
      const box = itemBox(layout, pendingFocus);
      pendingFocus = null;
      if (box) show(focusView(entry.view, box, entry.size, limits()));
    }
  });
  observer.observe(schema);
  return wrapper;
}

// Shape per kind and type; labelY puts the tag clear of the shape.
function symbol(kind, item) {
  switch (kind) {
    case 'equipment':
      return equipmentSymbol(item.type);
    case 'valve': {
      const parts = [];
      if (item.type === 'check') {
        parts.push(svg('path', { d: 'M-11,-8 L9,0 L-11,8 Z' }), svg('path', { class: 'bar', d: 'M11,-9 L11,9' }));
      } else {
        parts.push(svg('path', { d: 'M-11,-8 L0,0 L-11,8 Z M11,-8 L0,0 L11,8 Z' }));
      }
      if (ACTUATED.has(item.type)) parts.push(svg('path', { class: 'bar', d: 'M0,0 L0,-16' }), svg('path', { d: 'M-8,-16 A8,8 0 0 1 8,-16 Z' }));
      if (item.type === 'safety') parts.push(svg('path', { class: 'bar', d: 'M0,0 L0,-18 M-5,-12 L0,-18 L5,-12' }));
      if (item.type === 'unknown') parts.push(svg('text', { class: 'mark-text', y: 4, 'text-anchor': 'middle' }, '?'));
      return { shape: svg('g', {}, parts), labelY: ACTUATED.has(item.type) || item.type === 'safety' ? -26 : -14 };
    }
    case 'blind':
      return item.type === 'spectacle'
        ? { shape: svg('g', {}, svg('circle', { r: 6, cy: -7 }), svg('rect', { x: -3, y: -1, width: 6, height: 14 })), labelY: -18 }
        : { shape: svg('rect', { x: -3, y: -11, width: 6, height: 22 }), labelY: -16 };
    case 'junction':
      return { shape: svg('circle', { class: 'dot', r: 4 }), labelY: -10 };
    case 'terminal':
      return { shape: svg('path', { class: 'terminal-shape', d: 'M-20,-10 L8,-10 L18,0 L8,10 L-20,10 Z' }), labelY: 26 };
    default:
      return { shape: svg('circle', { r: 8 }), labelY: -14 };
  }
}

function equipmentSymbol(type) {
  if (ROTATING.has(type)) {
    return {
      shape: svg('g', {}, svg('path', { d: 'M-12,14 L-18,24 L18,24 L12,14' }), svg('circle', { r: 18 })),
      labelY: 40,
    };
  }
  if (UPRIGHT.has(type)) {
    const height = type === 'column' ? 70 : 54;
    return { shape: svg('rect', { x: -20, y: -height / 2, width: 40, height, rx: 18 }), labelY: height / 2 + 16 };
  }
  if (type === 'heat-exchanger') {
    return {
      shape: svg('g', {}, svg('rect', { x: -38, y: -15, width: 76, height: 30, rx: 4 }), svg('path', { class: 'bar thin', d: 'M-38,15 L38,-15' })),
      labelY: 32,
    };
  }
  if (type === 'electric-heater') {
    return {
      shape: svg('g', {}, svg('rect', { x: -34, y: -14, width: 68, height: 28, rx: 4 }), svg('path', { class: 'bar thin', d: 'M-24,0 l6,-7 l6,14 l6,-14 l6,14 l6,-14 l6,14 l6,-7' })),
      labelY: 30,
    };
  }
  return { shape: svg('rect', { x: -34, y: -15, width: 68, height: 30, rx: 6 }), labelY: 31 };
}

// Highlight data from a generated LOTOTO document.
export function highlightFrom(doc) {
  if (!doc || doc.refused) return null;
  return {
    target: doc.target.id,
    nodes: new Set(doc.envelope.nodes),
    lines: new Set(doc.envelope.lines),
    points: new Set(doc.isolationPoints.map((p) => p.id)),
  };
}

// Legend for the symbols in use plus, when a LOTOTO is highlighted, its colours.
export function renderLegend({ t, highlight }) {
  const item = (cls, shape, text) => h('span', { class: 'legend-item' },
    svg('svg', { class: `legend-symbol ${cls}`, viewBox: '-14 -12 28 24', width: 26, height: 22, 'aria-hidden': 'true' }, shape), text);
  return h('div', { class: 'legend' },
    item('valve', svg('path', { d: 'M-11,-8 L0,0 L-11,8 Z M11,-8 L0,0 L11,8 Z' }), t('ui.legend.isolating')),
    item('valve', [svg('path', { d: 'M-11,-8 L9,0 L-11,8 Z' }), svg('path', { class: 'bar', d: 'M11,-9 L11,9' })], t('ui.legend.check')),
    item('terminal', svg('path', { class: 'terminal-shape', d: 'M-13,-7 L4,-7 L11,0 L4,7 L-13,7 Z' }), t('ui.legend.terminal')),
    highlight ? h('span', { class: 'legend-item' }, h('span', { class: 'swatch envelope' }), t('ui.diagram.legend.envelope')) : null,
    highlight ? h('span', { class: 'legend-item' }, h('span', { class: 'swatch point' }), t('ui.diagram.legend.point')) : null,
    h('span', { class: 'muted' }, t('ui.legend.click')));
}
