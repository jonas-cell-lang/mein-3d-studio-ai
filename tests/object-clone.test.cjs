const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { cloneMany } = require('../src/object-clone.js');

test('Mehrfachkopien erhalten gemeinsame Geometrien und Materialien', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial();
  const first = new THREE.Mesh(geometry, material);
  const second = new THREE.Mesh(geometry, [material, material]);
  first.position.set(1, 2, 3);
  first.userData = { label: 'Erstes', groupId: 'old-group', occtShapeId: 7 };
  second.userData = { label: 'Zweites', geometryKernel: 'occt-wasm' };
  const copies = cloneMany([first, second], THREE, 0.5);
  try {
    assert.equal(copies[0].geometry, copies[1].geometry);
    assert.equal(copies[0].material, copies[1].material[0]);
    assert.equal(copies[1].material[0], copies[1].material[1]);
    assert.deepEqual(copies[0].position.toArray(), [1.5, 2, 3]);
    assert.equal(copies[0].userData.groupId, undefined);
    assert.equal(copies[0].userData.occtShapeId, undefined);
    assert.equal(copies[1].userData.geometryKernel, 'three-mesh-fallback');
  } finally {
    copies[0].geometry.dispose();
    copies[0].material.dispose();
    geometry.dispose();
    material.dispose();
  }
});

test('Fehler bei einem späteren Objekt gibt alle Klone genau einmal frei', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial();
  const first = new THREE.Mesh(geometry, material);
  const second = new THREE.Mesh(geometry, material);
  second.userData.circular = second.userData;
  const originalGeometryDispose = THREE.BufferGeometry.prototype.dispose;
  const originalMaterialDispose = THREE.Material.prototype.dispose;
  let geometryDisposals = 0;
  let materialDisposals = 0;
  THREE.BufferGeometry.prototype.dispose = function () {
    if (this !== geometry) geometryDisposals += 1;
    return originalGeometryDispose.call(this);
  };
  THREE.Material.prototype.dispose = function () {
    if (this !== material) materialDisposals += 1;
    return originalMaterialDispose.call(this);
  };
  try {
    assert.throws(() => cloneMany([first, second], THREE), /circular|cyclic/i);
    assert.equal(geometryDisposals, 1);
    assert.equal(materialDisposals, 1);
  } finally {
    THREE.BufferGeometry.prototype.dispose = originalGeometryDispose;
    THREE.Material.prototype.dispose = originalMaterialDispose;
    geometry.dispose();
    material.dispose();
  }
});

test('ungültige Objekte werden ohne partielle Kopien abgelehnt', () => {
  const source = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  try {
    assert.throws(() => cloneMany([source, { geometry: source.geometry, material: null }], THREE), /Material fehlt/);
  } finally {
    source.geometry.dispose();
    source.material.dispose();
  }
});
