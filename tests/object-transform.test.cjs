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

test('multi-selection uniform scaling preserves center and scales offsets and object sizes', () => {
  const { a, b } = makeScene();
  const api = require('../src/object-transform.js');
  const pivot = api.getWorldSelectionCenter([a, b], THREE);
  const beforeA = a.getWorldPosition(new THREE.Vector3());
  const beforeB = b.getWorldPosition(new THREE.Vector3());
  const beforeScaleA = a.scale.clone();
  const beforeScaleB = b.scale.clone();
  api.scaleSelectionAroundWorldCenter([a, b], 1.75, THREE);
  const afterA = a.getWorldPosition(new THREE.Vector3());
  const afterB = b.getWorldPosition(new THREE.Vector3());
  assert.ok(afterA.distanceTo(pivot.clone().add(beforeA.clone().sub(pivot).multiplyScalar(1.75))) < 1e-8);
  assert.ok(afterB.distanceTo(pivot.clone().add(beforeB.clone().sub(pivot).multiplyScalar(1.75))) < 1e-8);
  assert.ok(a.scale.distanceTo(beforeScaleA.multiplyScalar(1.75)) < 1e-8);
  assert.ok(b.scale.distanceTo(beforeScaleB.multiplyScalar(1.75)) < 1e-8);
  assert.ok(api.getWorldSelectionCenter([a, b], THREE).distanceTo(pivot) < 1e-8);
});

test('multi-selection scaling normalizes nested parent-child selections', () => {
  const parent = new THREE.Group();
  parent.position.set(3, -2, 4);
  parent.rotation.z = Math.PI / 5;
  parent.scale.set(2, 3, 1.5);
  const child = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), new THREE.MeshBasicMaterial());
  const sibling = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  parent.add(child, sibling);
  child.position.set(1, 0, 0);
  sibling.position.set(4, 2, 0);
  parent.updateMatrixWorld(true);
  const api = require('../src/object-transform.js');
  const pivot = api.getWorldSelectionCenter([parent, child, sibling], THREE);
  const beforeChild = child.getWorldPosition(new THREE.Vector3());
  const beforeSibling = sibling.getWorldPosition(new THREE.Vector3());
  const childScale = child.scale.clone();
  api.scaleSelectionAroundWorldCenter([parent, child, sibling], 2, THREE);
  const expectedParent = parent.getWorldPosition(new THREE.Vector3());
  assert.ok(expectedParent.distanceTo(pivot) < 1e-8,
    'Der Ursprung des ausgewählten Elternobjekts muss im Skalierungsschwerpunkt bleiben');
  const expectedChild = pivot.clone().add(beforeChild.sub(pivot).multiplyScalar(2));
  const expectedSibling = pivot.clone().add(beforeSibling.sub(pivot).multiplyScalar(2));
  assert.ok(child.getWorldPosition(new THREE.Vector3()).distanceTo(expectedChild) < 1e-8);
  assert.ok(sibling.getWorldPosition(new THREE.Vector3()).distanceTo(expectedSibling) < 1e-8);
  assert.ok(child.scale.distanceTo(childScale) < 1e-8,
    'Kindobjekt wurde trotz Auswahl des Elternobjekts doppelt skaliert');
});

test('multi-selection scaling rejects invalid factors without changing any member', () => {
  const { a, b } = makeScene();
  const api = require('../src/object-transform.js');
  const before = [a, b].map(object => ({
    position: object.position.clone(), scale: object.scale.clone()
  }));
  assert.throws(() => api.scaleSelectionAroundWorldCenter([a, b], 0, THREE), /Skalierungsfaktor/);
  [a, b].forEach((object, index) => {
    assert.ok(object.position.distanceTo(before[index].position) < 1e-12);
    assert.ok(object.scale.distanceTo(before[index].scale) < 1e-12);
  });
});

test('multi-selection translation preserves spacing and moves parent-child only once', () => {
  const parent = new THREE.Group();
  parent.position.set(4, -3, 2);
  parent.rotation.z = Math.PI / 3;
  parent.scale.set(2, 3, 1);
  const child = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  const sibling = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  parent.add(child, sibling);
  child.position.set(1, 0, 0);
  sibling.position.set(4, 2, 0);
  parent.updateMatrixWorld(true);
  const beforeChild = child.getWorldPosition(new THREE.Vector3());
  const beforeSibling = sibling.getWorldPosition(new THREE.Vector3());
  const beforeSpacing = beforeSibling.clone().sub(beforeChild);
  const api = require('../src/object-transform.js');
  api.translateSelectionAlongWorldAxis([parent, child, sibling], 'x', 17.5, THREE);
  const afterChild = child.getWorldPosition(new THREE.Vector3());
  const afterSibling = sibling.getWorldPosition(new THREE.Vector3());
  assert.ok(afterChild.distanceTo(beforeChild.clone().add(new THREE.Vector3(17.5, 0, 0))) < 1e-8);
  assert.ok(afterSibling.distanceTo(beforeSibling.clone().add(new THREE.Vector3(17.5, 0, 0))) < 1e-8);
  assert.ok(afterSibling.clone().sub(afterChild).distanceTo(beforeSpacing) < 1e-8,
    'Abstände innerhalb der Auswahl wurden verändert');
});

test('multi-selection translation validates the whole request before changing objects', () => {
  const { a, b } = makeScene();
  const beforeA = a.position.clone();
  const beforeB = b.position.clone();
  const api = require('../src/object-transform.js');
  assert.throws(() => api.translateSelectionAlongWorldAxis([a, b], 'invalid', 4, THREE), /Auswahl/);
  assert.ok(a.position.distanceTo(beforeA) < 1e-12 && b.position.distanceTo(beforeB) < 1e-12);
});

test('world translation rejects invalid axes and distances', () => {
  const { a } = makeScene();
  assert.throws(() => translateObjectAlongWorldAxis(a, 'q', 1, THREE), /Weltverschiebung/);
  assert.throws(() => translateObjectAlongWorldAxis(a, 'x', NaN, THREE), /Weltverschiebung/);
});

test('places geometry on a world plane under translated, rotated and non-uniform parent', () => {
  const parent = new THREE.Group();
  parent.position.set(7, -4, 3);
  parent.rotation.set(0.2, -0.3, Math.PI / 3);
  parent.scale.set(2, 3, 4);
  const object = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 6), new THREE.MeshBasicMaterial());
  parent.add(object);
  object.position.set(1, 2, 3);
  parent.updateMatrixWorld(true);
  const bounds = require('../src/object-transform.js').placeObjectOnWorldPlane(object, 'z', 0, THREE);
  assert.ok(Math.abs(bounds.min.z) < 1e-8, 'Objektunterseite liegt nicht auf der Welt-Z=0-Ebene');
});

test('preserves world bottom after arbitrary geometry scaling in a transformed parent', () => {
  const parent = new THREE.Group();
  parent.position.set(-3, 8, 2);
  parent.rotation.set(0.4, 0.1, -Math.PI / 4);
  parent.scale.set(1.5, 2.5, 3.5);
  const object = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 4), new THREE.MeshBasicMaterial());
  parent.add(object);
  object.position.set(2, -1, 0.5);
  parent.updateMatrixWorld(true);
  const api = require('../src/object-transform.js');
  const previousBottom = api.getWorldBounds(object, THREE).min.z;
  object.scale.set(2.2, 0.7, 1.8);
  object.updateMatrixWorld(true);
  const bounds = api.preserveWorldMinimumAfterTransform(object, 'z', previousBottom, THREE);
  assert.ok(Math.abs(bounds.min.z - previousBottom) < 1e-8,
    'Skalierung hat die Welt-Unterkante verschoben');
});

test('sets absolute world position without drifting under transformed parents', () => {
  const parent = new THREE.Group();
  parent.position.set(11, -5, 2);
  parent.rotation.set(0.4, -0.2, Math.PI / 3);
  parent.scale.set(2, 3, 4);
  const object = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  parent.add(object);
  object.position.set(3, -2, 1);
  parent.updateMatrixWorld(true);
  const target = new THREE.Vector3(-8, 12, 5.5);
  require('../src/object-transform.js').setObjectWorldPosition(object, target, THREE);
  assert.ok(object.getWorldPosition(new THREE.Vector3()).distanceTo(target) < 1e-8);
});

test('incremental world-axis rotations compose around one stable group center', () => {
  const { a, b } = makeScene();
  const api = require('../src/object-transform.js');
  const pivot = api.getWorldSelectionCenter([a, b], THREE);
  const startA = a.getWorldPosition(new THREE.Vector3());
  const startB = b.getWorldPosition(new THREE.Vector3());
  for (let step = 0; step < 12; step++) api.rotateAroundWorldCenter([a, b], 'z', Math.PI / 24, THREE);
  const expectedA = startA.clone().sub(pivot).applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2).add(pivot);
  const expectedB = startB.clone().sub(pivot).applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2).add(pivot);
  assert.ok(a.getWorldPosition(new THREE.Vector3()).distanceTo(expectedA) < 1e-7);
  assert.ok(b.getWorldPosition(new THREE.Vector3()).distanceTo(expectedB) < 1e-7);
});

test('a selected parent and its child are transformed only once', () => {
  const parent = new THREE.Group();
  const child = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  parent.add(child);
  child.position.set(2, 0, 0);
  parent.updateMatrixWorld(true);
  const childBefore = child.getWorldPosition(new THREE.Vector3());
  const pivot = getWorldSelectionCenter([parent, child], THREE);
  assert.ok(pivot.distanceTo(new THREE.Vector3(0, 0, 0)) < 1e-10);
  rotateAroundWorldCenter([parent, child], 'z', Math.PI / 2, THREE);
  const expected = childBefore.applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  assert.ok(child.getWorldPosition(new THREE.Vector3()).distanceTo(expected) < 1e-8);
});

test('rotation rejects unrepresentable shear without partially changing selection', () => {
  const safe = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  safe.position.set(-4, 0, 0);
  const parent = new THREE.Group();
  parent.scale.set(2, 3, 4);
  const constrained = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  constrained.position.set(2, 0, 0);
  parent.add(constrained);
  parent.updateMatrixWorld(true);
  safe.updateMatrixWorld(true);
  const beforeSafe = { position: safe.position.clone(), quaternion: safe.quaternion.clone(), scale: safe.scale.clone() };
  const beforeConstrained = { position: constrained.position.clone(), quaternion: constrained.quaternion.clone(), scale: constrained.scale.clone() };
  assert.throws(
    () => rotateAroundWorldCenter([safe, constrained], 'z', Math.PI / 4, THREE),
    /Scherung/
  );
  assert.ok(safe.position.distanceTo(beforeSafe.position) < 1e-12 &&
    safe.quaternion.angleTo(beforeSafe.quaternion) < 1e-12 &&
    safe.scale.distanceTo(beforeSafe.scale) < 1e-12,
    'erstes Objekt wurde trotz fehlgeschlagener Gesamtoperation verändert');
  assert.ok(constrained.position.distanceTo(beforeConstrained.position) < 1e-12 &&
    constrained.quaternion.angleTo(beforeConstrained.quaternion) < 1e-12 &&
    constrained.scale.distanceTo(beforeConstrained.scale) < 1e-12,
    'zweites Objekt wurde trotz fehlgeschlagener Gesamtoperation verändert');
});


test('Weltverschiebung weist singuläre Elternmatrix zurück, ohne Objekt zu verändern', () => {
  const parent = new THREE.Group();
  parent.position.set(3, 4, 5);
  parent.scale.set(0, 2, 3);
  const object = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  parent.add(object);
  object.position.set(2, 3, 4);
  parent.updateMatrixWorld(true);
  const before = object.position.clone();
  const api = require('../src/object-transform.js');

  assert.throws(() => api.translateObjectAlongWorldAxis(object, 'x', 5, THREE), /nicht invertierbaren/);
  assert.ok(object.position.distanceTo(before) < 1e-12);
  assert.throws(() => api.setObjectWorldPosition(object, new THREE.Vector3(10, 20, 30), THREE), /nicht invertierbaren/);
  assert.ok(object.position.distanceTo(before) < 1e-12);
});

test('Mehrfachverschiebung verändert kein Objekt, wenn ein Gruppenmitglied singulär ist', () => {
  const safe = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  safe.position.set(2, 3, 4);
  const parent = new THREE.Group();
  parent.position.set(-4, 2, 1);
  parent.scale.set(1, 0, 2);
  const constrained = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  constrained.position.set(5, 6, 7);
  parent.add(constrained);
  safe.updateMatrixWorld(true);
  parent.updateMatrixWorld(true);
  const beforeSafe = safe.position.clone();
  const beforeConstrained = constrained.position.clone();
  const api = require('../src/object-transform.js');

  assert.throws(() => api.translateSelectionAlongWorldAxis([safe, constrained], 'x', 9, THREE), /nicht invertierbaren/);
  assert.ok(safe.position.distanceTo(beforeSafe) < 1e-12,
    'erstes Objekt wurde trotz fehlgeschlagener Gesamtoperation verschoben');
  assert.ok(constrained.position.distanceTo(beforeConstrained) < 1e-12,
    'singuläres Gruppenmitglied wurde trotz fehlgeschlagener Gesamtoperation verändert');
});

test('Gruppenrotation weist singuläre Elternmatrix atomar zurück', () => {
  const safe = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  safe.position.set(-4, 2, 1);
  const parent = new THREE.Group();
  parent.position.set(3, 4, 5);
  parent.scale.set(0, 2, 3);
  const constrained = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  constrained.position.set(2, 3, 4);
  parent.add(constrained);
  safe.updateMatrixWorld(true);
  parent.updateMatrixWorld(true);

  const snapshot = object => ({
    position: object.position.clone(),
    quaternion: object.quaternion.clone(),
    scale: object.scale.clone()
  });
  const beforeSafe = snapshot(safe);
  const beforeConstrained = snapshot(constrained);

  assert.throws(
    () => rotateAroundWorldCenter([safe, constrained], 'z', Math.PI / 4, THREE),
    /nicht invertierbaren Elterntransformation/
  );

  for (const [object, before] of [[safe, beforeSafe], [constrained, beforeConstrained]]) {
    assert.ok(object.position.distanceTo(before.position) < 1e-12);
    assert.ok(object.quaternion.angleTo(before.quaternion) < 1e-12);
    assert.ok(object.scale.distanceTo(before.scale) < 1e-12);
  }
});
