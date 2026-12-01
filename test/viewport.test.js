// Zoom and pan of the schema (src/ui/viewport.js): pure arithmetic, display only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ABSOLUTE_MIN_SCALE, LABEL_MIN_SCALE, MAX_SCALE, fitView, focusView, itemBox, markerScale, panBy, scaleLimits, zoomAt,
} from '../src/ui/viewport.js';
import { layoutProject } from '../src/ui/layout.js';
import { prepareDexpiImport } from '../src/core/dexpi-import.js';
import { emptyProject } from '../src/core/edit.js';
import { readFixture } from './helpers/dexpi.js';
import { loadExample } from './helpers/project.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const toScreen = (view, [u, v]) => [u * view.scale + view.x, v * view.scale + view.y];

test('fitting shows the whole layout centred, never enlarged beyond 100 %', () => {
  const content = { width: 1270, height: 660 };
  const view = fitView(content, { width: 635, height: 660 });
  close(view.scale, 0.5);
  assert.deepEqual(toScreen(view, [0, 0]), [0, 165]);
  assert.deepEqual(toScreen(view, [1270, 660]), [635, 495]);
  assert.equal(fitView({ width: 200, height: 100 }, { width: 1000, height: 800 }).scale, 1);
  assert.deepEqual(fitView(content, { width: 0, height: 0 }), { scale: 1, x: 0, y: 0 }, 'no size yet: no division by zero');
});

test('zooming keeps the point under the mouse pointer where it is, within the limits', () => {
  const limits = { min: 0.25, max: MAX_SCALE };
  const view = { scale: 1, x: 10, y: 20 };
  const pointer = { x: 300, y: 200 };
  const layoutPoint = [(pointer.x - view.x) / view.scale, (pointer.y - view.y) / view.scale];
  const zoomed = zoomAt(view, 2, pointer, limits);
  close(zoomed.scale, 2);
  const [sx, sy] = toScreen(zoomed, layoutPoint);
  close(sx, pointer.x);
  close(sy, pointer.y);
  assert.equal(zoomAt(view, 100, pointer, limits).scale, MAX_SCALE, 'not endlessly in');
  assert.equal(zoomAt(view, 0.001, pointer, limits).scale, 0.25, 'not endlessly out');
});

test('the zoom limits: half the fitted size at most out (never beyond 1:20), 400 % in', () => {
  const content = { width: 1270, height: 660 };
  close(scaleLimits(content, { width: 635, height: 660 }).min, 0.25);
  assert.equal(scaleLimits(content, { width: 635, height: 660 }).max, 4);
  assert.equal(scaleLimits({ width: 200, height: 100 }, { width: 1000, height: 800 }).min, 0.5, 'small schema: down to 50 %');
  assert.equal(scaleLimits({ width: 100000, height: 100 }, { width: 100, height: 100 }).min, ABSOLUTE_MIN_SCALE);
});

test('panning moves the view by the dragged distance', () => {
  assert.deepEqual(panBy({ scale: 2, x: 1, y: 2 }, 10, -5), { scale: 2, x: 11, y: -3 });
});

test('focus on an item: it comes to the middle at 100 % or more, so it can be found in a large schema', () => {
  const viewport = { width: 800, height: 400 };
  const limits = { min: 0.25, max: 4 };
  const box = { left: 960, right: 1040, top: 460, bottom: 540 };
  const out = focusView({ scale: 0.4, x: 0, y: 0 }, box, viewport, limits);
  assert.equal(out.scale, 1);
  assert.deepEqual(toScreen(out, [1000, 500]), [400, 200]);
  assert.equal(focusView({ scale: 2.5, x: 0, y: 0 }, box, viewport, limits).scale, 2.5, 'already zoomed in further: stays');
});

test('the box of a node or a line of the layout; an id that is not drawn has none', () => {
  const layout = layoutProject(loadExample());
  const pump = layout.nodes.find((n) => n.id === 'P-101');
  assert.deepEqual(itemBox(layout, 'P-101'), { left: pump.x - 40, right: pump.x + 40, top: pump.y - 40, bottom: pump.y + 40 });
  const line = layout.lines.find((l) => l.id === 'L-104');
  const box = itemBox(layout, 'L-104', 0);
  for (const [x, y] of line.points) assert.ok(x >= box.left && x <= box.right && y >= box.top && y <= box.bottom);
  assert.equal(itemBox(layout, 'DR-101'), null, 'a drain is not a node of the schema');
});

test('isolation points stay marked when zoomed out: the marker never gets smaller than 18 px', () => {
  assert.equal(markerScale(1), 1);
  assert.equal(markerScale(0.6), 1);
  for (const scale of [0.4, 0.2, 0.1, ABSOLUTE_MIN_SCALE]) close(30 * scale * markerScale(scale), 18);
  assert.ok(LABEL_MIN_SCALE * 11 >= 4.9, 'tags are hidden only below about 5 px');
});

test('the largest example schemas (DEXPI 2.0 reference, 1.3 C01) fit and focus without trouble', async () => {
  for (const path of ['2.0/reference_pid.xml', '1.3/C01 DEXPI Reference P&ID/C01V04-VER.EX01.xml']) {
    const { project } = await prepareDexpiImport(emptyProject('x'), 'x.xml', readFixture(path));
    const layout = layoutProject(project);
    const viewport = { width: 760, height: 430 };
    const view = fitView(layout, viewport);
    assert.ok(view.scale > 0 && view.scale <= 1);
    for (const n of layout.nodes) {
      const [x, y] = toScreen(view, [n.x, n.y]);
      assert.ok(x >= 0 && x <= viewport.width && y >= 0 && y <= viewport.height, `${n.id} inside the fitted view`);
      const focused = focusView(view, itemBox(layout, n.id), viewport, scaleLimits(layout, viewport));
      assert.deepEqual(toScreen(focused, [n.x, n.y]).map(Math.round), [380, 215]);
    }
  }
});

test('the zoom is display only: no zoom or view state in the project, storage or hashes', () => {
  for (const file of ['src/ui/storage.js', 'src/core/hash.js', 'src/core/project-file.js', 'src/core/edit.js']) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /viewport|schemaFocus|zoom/i, file);
  }
  const app = readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /project\.[a-zA-Z.]*(zoom|view|schemaFocus)/i, 'nothing about the view is written into the project');
});
