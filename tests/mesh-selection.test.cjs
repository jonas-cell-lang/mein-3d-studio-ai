const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const {
  resolveTriangle,
  resolveFeatureEdges,
  createOverlayGeometry,
  createEdgeOverlayGeometry
} = require('../src/mesh-selection.js');

test('resolveTriangle handles indexed geometry and transforms vertices into world space', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, 2, 0, 0, 0, 2, 0, 9, 9, 9
  ], 3));
  geometry.setIndex([0, 1, 2]);
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(4, -3, 2),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)),
    new THREE.Vector3(2, 2, 2)
  );
  const triangle = resolveTriangle(geometry, 0, matrix, THREE);
  assert.ok(triangle);
  assert.deepEqual(triangle.vertexIndices, [0, 1, 2]);
  assert.ok(Math.abs(triangle.areaWorldUnits2 - 8) < 1e-9);
  assert.ok(Math.abs(triangle.normal[2] - 1) < 1e-9);
  assert.ok(Math.abs(triangle.vertices[0][0] - 4) < 1e-9);
  assert.ok(Math.abs(triangle.vertices[0][1] + 3) < 1e-9);
});

test('resolveTriangle supports non-indexed STL-style triangle buffers', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, 1, 0, 0, 0, 1, 0,
    0, 0, 1, 1, 0, 1, 0, 1, 1
  ], 3));
  const triangle = resolveTriangle(geometry, 1, new THREE.Matrix4(), THREE);
  assert.ok(triangle);
  assert.deepEqual(triangle.vertexIndices, [3, 4, 5]);
  assert.ok(Math.abs(triangle.areaWorldUnits2 - 0.5) < 1e-9);
  assert.deepEqual(triangle.normal, [0, 0, 1]);
});

test('resolveTriangle rejects invalid indices, malformed transforms and degenerate triangles', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, 1, 0, 0, 2, 0, 0
  ], 3));
  assert.equal(resolveTriangle(geometry, 0, new THREE.Matrix4(), THREE), null);
  assert.equal(resolveTriangle(geometry, -1, new THREE.Matrix4(), THREE), null);
  assert.equal(resolveTriangle(geometry, 1, new THREE.Matrix4(), THREE), null);
  const invalidTransform = new THREE.Matrix4();
  invalidTransform.elements[0] = NaN;
  assert.equal(resolveTriangle(geometry, 0, invalidTransform, THREE), null);
});

test('resolveFeatureEdges finds the twelve sharp box edges', () => {
  const geometry = new THREE.BoxGeometry(2, 2, 2);
  const edges = resolveFeatureEdges(geometry, new THREE.Matrix4(), THREE);
  assert.equal(edges.length, 12);
  assert.ok(edges.every(edge => !edge.boundary && edge.adjacentFaceCount === 2));
  assert.ok(edges.every(edge => Math.abs(edge.lengthWorldUnits - 2) < 1e-6));
  assert.equal(new Set(edges.map(edge => edge.key)).size, 12);
});

test('resolveFeatureEdges welds non-indexed STL vertices and keeps sharp boundaries', () => {
  const geometry = new THREE.BoxGeometry(2, 2, 2).toNonIndexed();
  const edges = resolveFeatureEdges(geometry, new THREE.Matrix4(), THREE);
  assert.equal(edges.length, 12);
  assert.ok(edges.every(edge => !edge.boundary && edge.adjacentFaceCount === 2));
  assert.ok(edges.every(edge => edge.start.every(Number.isFinite) && edge.end.every(Number.isFinite)));
});

test('resolveFeatureEdges excludes coplanar triangulation diagonals on a subdivided plane', () => {
  const geometry = new THREE.PlaneGeometry(4, 4, 3, 3);
  const edges = resolveFeatureEdges(geometry, new THREE.Matrix4(), THREE);
  assert.equal(edges.length, 12);
  assert.ok(edges.every(edge => edge.boundary && edge.adjacentFaceCount === 1));
  assert.ok(edges.every(edge => Math.abs(edge.start[2]) < 1e-8 && Math.abs(edge.end[2]) < 1e-8));
});

test('resolveFeatureEdges returns transformed world-space edges under rotation and nonuniform scale', () => {
  const geometry = new THREE.BoxGeometry(2, 2, 2);
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(4, -3, 2),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)),
    new THREE.Vector3(2, 3, 1)
  );
  const edges = resolveFeatureEdges(geometry, matrix, THREE);
  assert.equal(edges.length, 12);
  assert.ok(edges.every(edge => edge.start.every(Number.isFinite) && edge.end.every(Number.isFinite)));
  const center = edges.reduce((sum, edge) => sum.map((value, axis) =>
    value + (edge.start[axis] + edge.end[axis]) / 2 / edges.length), [0, 0, 0]);
  assert.ok(center.every((value, axis) => Math.abs(value - [4, -3, 2][axis]) < 1e-6));
  assert.ok(edges.every(edge => edge.lengthWorldUnits > 0));
});

test('resolveFeatureEdges rejects malformed transforms and invalid geometry buffers', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const invalidTransform = new THREE.Matrix4();
  invalidTransform.elements[4] = Infinity;
  assert.deepEqual(resolveFeatureEdges(geometry, invalidTransform, THREE), []);
  const malformed = new THREE.BufferGeometry();
  malformed.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
  assert.deepEqual(resolveFeatureEdges(malformed, new THREE.Matrix4(), THREE), []);
});

test('createOverlayGeometry creates one independent indexed triangle', () => {
  const triangle = {
    vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]]
  };
  const geometry = createOverlayGeometry(triangle, THREE);
  assert.ok(geometry);
  assert.equal(geometry.getAttribute('position').count, 3);
  assert.deepEqual(Array.from(geometry.index.array), [0, 1, 2]);
  assert.deepEqual(Array.from(geometry.getAttribute('normal').array), [0, 0, 1, 0, 0, 1, 0, 0, 1]);
});

test('createEdgeOverlayGeometry builds line segments and rejects malformed edges', () => {
  const edges = [
    { start: [0, 0, 0], end: [1, 0, 0] },
    { start: [1, 0, 0], end: [1, 1, 0] }
  ];
  const geometry = createEdgeOverlayGeometry(edges, THREE);
  assert.ok(geometry);
  assert.equal(geometry.getAttribute('position').count, 4);
  assert.deepEqual(Array.from(geometry.getAttribute('position').array), [
    0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0
  ]);
  assert.equal(createEdgeOverlayGeometry([{ start: [0, 0, 0], end: [NaN, 1, 0] }], THREE), null);
});
