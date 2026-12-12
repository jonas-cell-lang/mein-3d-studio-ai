const test = require('node:test');
const assert = require('node:assert/strict');

test('OCCT-Shape wird erst nach erfolgreicher Prüfung dauerhaft übernommen', async () => {
  const { createRetainedShape } = await import('../research/geometry-kernel-prototype/shape-ownership.mjs');
  const released = [];
  const shape = { id: 'valid-box' };
  const shapes = new Map();
  const result = createRetainedShape(
    { release: value => released.push(value) },
    shapes,
    () => shape,
    value => ({ volumeMM3: 6000, mesh: { triangles: 12 }, checked: value === shape }),
    () => 7
  );

  assert.equal(result.shapeId, 7);
  assert.equal(result.volumeMM3, 6000);
  assert.equal(shapes.get(7), shape);
  assert.equal(released.length, 0);
});

test('OCCT-Shape wird freigegeben, wenn Tessellierung oder Prüfung fehlschlägt', async () => {
  const { createRetainedShape } = await import('../research/geometry-kernel-prototype/shape-ownership.mjs');
  const released = [];
  const shape = { id: 'failed-box' };
  const shapes = new Map();

  assert.throws(() => createRetainedShape(
    { release: value => released.push(value) },
    shapes,
    () => shape,
    () => { throw new Error('Tessellierung fehlgeschlagen'); },
    () => 8
  ), /Tessellierung fehlgeschlagen/);

  assert.deepEqual(released, [shape]);
  assert.equal(shapes.size, 0);
});

test('OCCT-Shape wird bei ungültiger oder doppelter Kennung freigegeben', async () => {
  const { createRetainedShape } = await import('../research/geometry-kernel-prototype/shape-ownership.mjs');
  const released = [];
  const existing = { id: 'existing' };
  const candidate = { id: 'candidate' };
  const shapes = new Map([[9, existing]]);

  assert.throws(() => createRetainedShape(
    { release: value => released.push(value) },
    shapes,
    () => candidate,
    () => ({ volumeMM3: 1 }),
    () => 9
  ), /bereits vergeben/);

  assert.deepEqual(released, [candidate]);
  assert.equal(shapes.get(9), existing);
});

test('fehlgeschlagene Shape-Erzeugung erzeugt keinen falschen Release-Aufruf', async () => {
  const { createRetainedShape } = await import('../research/geometry-kernel-prototype/shape-ownership.mjs');
  const released = [];

  assert.throws(() => createRetainedShape(
    { release: value => released.push(value) },
    new Map(),
    () => { throw new Error('Kernel-Erzeugung fehlgeschlagen'); },
    () => ({ volumeMM3: 1 }),
    () => 10
  ), /Kernel-Erzeugung fehlgeschlagen/);

  assert.deepEqual(released, []);
});

test('tatsächliche Handle-ID kann nicht durch Ergebnisdetails überschrieben werden', async () => {
  const { createRetainedShape } = await import('../research/geometry-kernel-prototype/shape-ownership.mjs');
  const released = [];
  const shape = { id: 'owned-shape' };
  const shapes = new Map();
  const result = createRetainedShape(
    { release: value => released.push(value) },
    shapes,
    () => shape,
    () => ({ shapeId: 999, volumeMM3: 12 }),
    () => 17
  );

  assert.equal(result.shapeId, 17);
  assert.equal(shapes.get(result.shapeId), shape);
  assert.equal(shapes.has(999), false);
  assert.deepEqual(released, []);
});
