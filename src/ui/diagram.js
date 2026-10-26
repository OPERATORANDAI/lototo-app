// Schema of the P&ID topology as SVG, with automatic layout and recognisable symbols (pump,
// vessel, heat exchanger, valve, check valve, connection to outside). It is a view for checking
// the entered connections, not a drawing tool: the real P&ID remains the reference.
// It scales to its panel. A selected item is ringed; a generated LOTOTO is highlighted.
// pickable: ids that can be chosen (step 3: equipment), shown with a dashed outline.
import { findItem, isAutoNumbered } from '../core/edit.js';
import { h, svg } from './dom.js';
import { layoutProject } from './layout.js';

const ACTUATED = new Set(['control', 'on-off']);
const ROTATING = new Set(['pump', 'compressor', 'fan']);
const UPRIGHT = new Set(['vessel', 'tank', 'column', 'reactor', 'filter']);

export function renderDiagram({ project, t, labels, highlight, selected, onSelect, pickable = null }) {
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
      svg('text', { class: n.kind === 'equipment' ? 'tag strong' : 'tag', y: labelY, 'text-anchor': 'middle' }, labels[n.id] ?? n.id));
  });

  return svg('svg', {
    class: pickable ? 'schema picking' : 'schema', viewBox: `0 0 ${layout.width} ${layout.height}`, preserveAspectRatio: 'xMidYMid meet',
    role: 'group', 'aria-label': t('ui.diagram.label'),
  }, svg('g', {}, lines), svg('g', {}, nodes));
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
