const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { getWorldSelectionCenter, rotateAroundWorldCenter } = require('../src/object-transform.js');

function makeScene() {
  const parent = new THREE.Group();
  parent.rotation.z = Math.PI / 2;
  parent.scale.setScalar(2);
  const a = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  const b = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  parent.add(a, b);
  a.position.set(1, 0, 0);
  b.position.set(3, 1, 0);
  parent.updateMatrixWorld(true);
  return { parent, a, b };
}

test('selection pivot uses world positions, not local parent coordinates', () => {
  const { a, b } = makeScene();
  const center = getWorldSelectionCenter([a, b], THREE);
  assert.deepEqual(center.toArray(), [-1, 4, 0]);
});

test('rotates multiple objects around shared world pivot under transformed parent', () => {
  const { a, b } = makeScene();
  const beforeA = a.getWorldPosition(new THREE.Vector3());
  const beforeB = b.getWorldPosition(new THREE.Vector3());
  const center = getWorldSelectionCenter([a, b], THREE);
  rotateAroundWorldCenter([a, b], 'z', Math.PI / 2, THREE);
  const expectedA = beforeA.clone().sub(center).applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2).add(center);
  const expectedB = beforeB.clone().sub(center).applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2).add(center);
  assert.ok(a.getWorldPosition(new THREE.Vector3()).distanceTo(expectedA) < 1e-8);
  assert.ok(b.getWorldPosition(new THREE.Vector3()).distanceTo(expectedB) < 1e-8);
});

test('rejects invalid axis, angle and empty selection', () => {
  const { a } = makeScene();
  assert.throws(() => rotateAroundWorldCenter([], 'x', 1, THREE), /Objekte/);
  assert.throws(() => rotateAroundWorldCenter([a], 'q', 1, THREE), /Rotation/);
  assert.throws(() => rotateAroundWorldCenter([a], 'x', Infinity, THREE), /Rotation/);
});
