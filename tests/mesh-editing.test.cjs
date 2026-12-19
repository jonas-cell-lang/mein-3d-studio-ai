const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { moveVertex } = require('../src/mesh-editing.js');

test('moveVertex updates a shared indexed vertex and refreshes derived geometry data', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0
  ], 3));
  geometry.setIndex([0, 1, 2, 1, 3, 2]);
  geometry.computeVertexNormals();
  const result = moveVertex(geometry, 1, [0, 0, 2]);
  assert.equal(result.ok, true);
  assert.equal(result.affectedVertexCount, 1);
  assert.deepEqual(result.from, [1, 0, 0]);
  assert.deepEqual(result.to, [1, 0, 2]);
  assert.deepEqual([
    geometry.attributes.position.getX(1),
    geometry.attributes.position.getY(1),
    geometry.attributes.position.getZ(1)
  ], [1, 0, 2]);
  assert.ok(geometry.boundingBox.max.z >= 2);
  assert.ok(geometry.attributes.normal);
});

test('moveVertex welds coincident non-indexed STL vertices to avoid cracks', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, 1, 0, 0, 0, 1, 0,
    1, 0, 0, 1, 1, 0, 0, 1, 0
  ], 3));
  const result = moveVertex(geometry, 1, [0, 0, 0.5]);
  assert.equal(result.ok, true);
  assert.equal(result.affectedVertexCount, 2);
  for (const index of [1, 3]) {
    assert.ok(Math.abs(geometry.attributes.position.getZ(index) - 0.5) < 1e-7);
  }
  assert.ok(geometry.boundingSphere);
});

test('moveVertex rejects invalid indices, malformed offsets and zero movement without mutation', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  const before = Array.from(geometry.attributes.position.array);
  assert.equal(moveVertex(geometry, -1, [1, 0, 0]).ok, false);
  assert.equal(moveVertex(geometry, 0, [NaN, 0, 0]).ok, false);
  assert.equal(moveVertex(geometry, 0, [0, 0, 0]).reason, 'zero-offset');
  assert.deepEqual(Array.from(geometry.attributes.position.array), before);
});

test('moveVertex uses a configurable weld tolerance and does not move nearby unrelated vertices', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, 0.00001, 0, 0, 1, 0, 0
  ], 3));
  const result = moveVertex(geometry, 0, [0, 1, 0], { weldTolerance: 1e-7 });
  assert.equal(result.affectedVertexCount, 1);
  assert.equal(geometry.attributes.position.getY(1), 0);
});
