// Zoom and pan of the schema as pure arithmetic (no DOM, tested in Node). A view is
// { scale, x, y }: a point (u, v) of the layout is drawn at (u * scale + x, v * scale + y) pixels.
// The view is display only: it is never stored in the project, in IndexedDB or in the input hash.

export const MAX_SCALE = 4;
// Never further out than half the fitted size (and never beyond 1:20), never further in than 400 %.
export const MIN_SCALE_FACTOR = 0.5;
export const ABSOLUTE_MIN_SCALE = 0.05;
// Below this scale the tags are smaller than about 5 px and are hidden; the markings stay.
export const LABEL_MIN_SCALE = 0.45;
export const ZOOM_STEP = 1.25;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// The whole layout fitted in the viewport, centred, never enlarged beyond 100 %.
export function fitView(content, viewport) {
  if (!(viewport.width > 0 && viewport.height > 0)) return { scale: 1, x: 0, y: 0 };
  const scale = Math.min(1, viewport.width / content.width, viewport.height / content.height);
  return centreOn({ x: content.width / 2, y: content.height / 2 }, scale, viewport);
}

export function scaleLimits(content, viewport) {
  const fitted = fitView(content, viewport).scale;
  return { min: Math.max(ABSOLUTE_MIN_SCALE, Math.min(fitted, 1) * MIN_SCALE_FACTOR), max: MAX_SCALE };
}

// Zoom by `factor` around a point in pixels (the mouse pointer), which stays where it is.
export function zoomAt(view, factor, point, limits) {
  const scale = clamp(view.scale * factor, limits.min, limits.max);
  const k = scale / view.scale;
  return { scale, x: point.x - (point.x - view.x) * k, y: point.y - (point.y - view.y) * k };
}

export function panBy(view, dx, dy) {
  return { ...view, x: view.x + dx, y: view.y + dy };
}

// The layout point `centre` in the middle of the viewport at the given scale.
export function centreOn(centre, scale, viewport) {
  return { scale, x: viewport.width / 2 - centre.x * scale, y: viewport.height / 2 - centre.y * scale };
}

// Shows one item (its box in layout units) in the middle, at 100 % or more if the view was
// already zoomed in further, so it can be found in a large schema.
export function focusView(view, box, viewport, limits) {
  const scale = clamp(Math.max(view.scale, 1), limits.min, limits.max);
  return centreOn({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }, scale, viewport);
}

// Box around a node or a line of the layout, in layout units; null if the id is not drawn.
export function itemBox(layout, id, pad = 40) {
  const node = layout.nodes.find((n) => n.id === id);
  if (node) return { left: node.x - pad, right: node.x + pad, top: node.y - pad, bottom: node.y + pad };
  const line = layout.lines.find((l) => l.id === id);
  if (!line) return null;
  const xs = line.points.map(([x]) => x);
  const ys = line.points.map(([, y]) => y);
  return { left: Math.min(...xs) - pad, right: Math.max(...xs) + pad, top: Math.min(...ys) - pad, bottom: Math.max(...ys) + pad };
}

// Isolation points are marked at every zoom level: their marker grows when zooming out so that
// it stays at least `minPixels` across on screen.
export function markerScale(scale, size = 30, minPixels = 18) {
  return Math.max(1, minPixels / (size * scale));
}
