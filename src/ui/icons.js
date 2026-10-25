// Small stroke icons (24×24 grid, currentColor). Decorative: the text next to them carries the
// meaning, so they are hidden from screen readers.
import { svg } from './dom.js';

const PATHS = {
  lock: ['M8 11V7a4 4 0 0 1 8 0v4', { rect: { x: 5, y: 11, width: 14, height: 10, rx: 2 } }],
  file: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5'],
  flow: ['M4 8h14l-3-3', 'M20 16H6l3 3'],
  warning: ['M12 3L2 20h20z', 'M12 10v4', 'M12 17h.01'],
  bell: ['M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z', 'M10 21h4'],
  matrix: ['M4 4h16v16H4z', 'M4 10h16M4 15h16M10 4v16'],
  steps: ['M8 3h8v5H8z', 'M12 8v8M9 12h6', 'M8 16h8v5H8z'],
  check: ['M5 12l5 5 9-10'],
  cross: ['M6 6l12 12M18 6L6 18'],
  arrow: ['M5 12h14M13 6l6 6-6 6'],
  chevron: ['M9 6l6 6-6 6'],
  info: ['M12 11v5', 'M12 8h.01', { circle: { cx: 12, cy: 12, r: 9 } }],
  upload: ['M12 16V4', 'M7 9l5-5 5 5', 'M5 20h14'],
  edit: ['M4 20h4L19 9l-4-4L4 16z'],
  trash: ['M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'],
};

export function icon(name, { size = 18 } = {}) {
  const parts = PATHS[name];
  if (!parts) throw new Error(`Unknown icon: ${name}`);
  return svg('svg', {
    class: `icon icon-${name}`, width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  }, parts.map((p) => (typeof p === 'string' ? svg('path', { d: p }) : Object.entries(p).map(([tag, attrs]) => svg(tag, attrs)))));
}
