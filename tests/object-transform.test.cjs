const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { getWorldSelectionCenter, translateObjectAlongWorldAxis, rotateAroundWorldCenter } = require('../src/object-transform.js');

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
  assert.ok(center.distanceTo(new THREE.Vector3(-1, 4, 0)) < 1e-10);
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
  assert.throws(() => rotateAroundWorldCenter([a], 'q', 1, THREE), /Gruppenrotation/);
  assert.throws(() => rotateAroundWorldCenter([a], 'x', Infinity, THREE), /Gruppenrotation/);
});

test('world-axis translation remains correct under rotated non-uniform parent scale', () => {
  const parent = new THREE.Group();
  parent.position.set(5, -2, 7);
  parent.rotation.z = Math.PI / 3;
  parent.scale.set(2, 3, 4);
  const object = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  parent.add(object);
  object.position.set(1, 2, 3);
  parent.updateMatrixWorld(true);
  const before = object.getWorldPosition(new THREE.Vector3());
  translateObjectAlongWorldAxis(object, 'z', -before.z, THREE);
  const after = object.getWorldPosition(new THREE.Vector3());
  assert.ok(after.distanceTo(new THREE.Vector3(before.x, before.y, 0)) < 1e-9);
  translateObjectAlongWorldAxis(object, 'x', 12.5, THREE);
  const moved = object.getWorldPosition(new THREE.Vector3());
  assert.ok(moved.distanceTo(new THREE.Vector3(before.x + 12.5, before.y, 0)) < 1e-9);
});

test('world translation rejects invalid axes and distances', () => {
  const { a } = makeScene();
  assert.throws(() => translateObjectAlongWorldAxis(a, 'q', 1, THREE), /Weltverschiebung/);
  assert.throws(() => translateObjectAlongWorldAxis(a, 'x', NaN, THREE), /Weltverschiebung/);
});
