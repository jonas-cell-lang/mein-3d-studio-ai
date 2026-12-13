const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { resolveTriangle, createOverlayGeometry } = require('../src/mesh-selection.js');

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
