// Topology diagram of the P&ID as SVG, with automatic layout. It is a view for checking the
// entered connections, not a drawing tool: the real P&ID remains the reference.
// A generated LOTOTO is highlighted: envelope in one colour, isolation points in another.
import { findItem } from '../core/edit.js';
import { itemsOf } from '../core/model.js';
import { h, svg } from './dom.js';
import { layoutProject } from './layout.js';

const ACTUATED = new Set(['control', 'on-off']);

export function renderDiagram({ project, t, labels, highlight, onSelect }) {
  const layout = layoutProject(project);
  if (layout.nodes.length === 0) return h('p', { class: 'muted' }, t('ui.diagram.empty'));

  const position = new Map(layout.nodes.map((n) => [n.id, n]));
  const inEnvelope = (id) => highlight?.nodes.has(id);
  const lines = layout.lines.map((l) => {
    const a = position.get(l.from);
    const b = position.get(l.to);
    return svg('line', {
      x1: a.x, y1: a.y, x2: b.x, y2: b.y,
      class: highlight?.lines.has(l.id) ? 'pipe envelope' : 'pipe',
    }, svg('title', {}, labels[l.id] ?? l.id));
  });
  const nodes = layout.nodes.map((n) => {
    const item = findItem(project, n.id)?.item ?? {};
    const classes = ['node', n.kind, item.type ?? '', inEnvelope(n.id) ? 'envelope' : '', highlight?.points.has(n.id) ? 'point' : '']
      .filter(Boolean).join(' ');
    return svg('g', {
      class: classes, transform: `translate(${n.x} ${n.y})`, tabindex: 0, role: 'button',
      onclick: () => onSelect(findItem(project, n.id).collection, n.id),
      onkeydown: (e) => { if (e.key === 'Enter') onSelect(findItem(project, n.id).collection, n.id); },
    }, svg('title', {}, labels[n.id] ?? n.id), symbol(n.kind, item), svg('text', {
      class: 'tag', y: n.kind === 'equipment' ? 4 : 28, 'text-anchor': 'middle',
    }, labels[n.id] ?? n.id));
  });

  const legend = h('p', { class: 'legend' },
    h('span', { class: 'swatch envelope' }), ` ${t('ui.diagram.legend.envelope')} `,
    h('span', { class: 'swatch point' }), ` ${t('ui.diagram.legend.point')}`);

  return h('section', { class: 'diagram' },
    h('p', { class: 'muted' }, t('ui.diagram.hint')),
    highlight ? h('p', {}, t('ui.diagram.highlight', { target: labels[highlight.target] ?? highlight.target })) : null,
    highlight ? legend : null,
    h('div', { class: 'diagram-wrap' },
      svg('svg', { viewBox: `0 0 ${layout.width} ${layout.height}`, width: layout.width, height: layout.height, role: 'img' },
        svg('g', {}, lines), svg('g', {}, nodes))));
}

function symbol(kind, item) {
  switch (kind) {
    case 'equipment':
      return svg('rect', { x: -44, y: -18, width: 88, height: 36, rx: 6 });
    case 'valve': {
      const body = svg('path', { d: 'M-14,-9 L14,9 L14,-9 L-14,9 Z' });
      const parts = [body];
      if (item.type === 'check') parts.push(svg('path', { class: 'mark', d: 'M-14,-9 L0,0 L-14,9 Z' }));
      if (ACTUATED.has(item.type)) parts.push(svg('line', { x1: 0, y1: 0, x2: 0, y2: -18 }), svg('rect', { x: -7, y: -26, width: 14, height: 8 }));
      if (item.type === 'safety') parts.push(svg('path', { d: 'M0,0 L0,-20 M-5,-14 L0,-20 L5,-14' }));
      return svg('g', {}, parts);
    }
    case 'blind':
      return svg('rect', { x: -4, y: -12, width: 8, height: 24 });
    case 'junction':
      return svg('circle', { r: 5 });
    case 'terminal':
      return svg('path', { d: 'M-16,-10 L8,-10 L18,0 L8,10 L-16,10 Z' });
    default:
      return svg('circle', { r: 8 });
  }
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

export function equipmentChoices(project) {
  return itemsOf(project, 'equipment').map((e) => e.id);
}
