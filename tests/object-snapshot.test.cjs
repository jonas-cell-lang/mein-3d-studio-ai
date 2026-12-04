const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
globalThis.THREE = THREE;
const snapshots = require('../src/object-snapshot.js');

test('erfolgreiche Objekt-Snapshots klonen Geometrie, Material und Transformationen', () => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 4),
    [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial()]);
  mesh.position.set(1, 2, 3);
  mesh.userData = { label: 'Testkörper', nested: { value: 7 } };
  const state = snapshots.capture([mesh]);
  try {
    assert.equal(state.length, 1);
    assert.notEqual(state[0].geometry, mesh.geometry);
    assert.notEqual(state[0].material[0], mesh.material[0]);
    assert.notEqual(state[0].material[1], mesh.material[1]);
    assert.deepEqual(state[0].position.toArray(), [1, 2, 3]);
    assert.deepEqual(state[0].userData, mesh.userData);
  } finally {
    snapshots.disposeSnapshot(state);
    mesh.geometry.dispose();
    mesh.material.forEach(material => material.dispose());
  }
});

test('fehlgeschlagener Material-Klon gibt bereits geklonte Ressourcen frei', () => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial()]);
  const originalGeometryClone = THREE.BufferGeometry.prototype.clone;
  const originalMaterialClone = THREE.Material.prototype.clone;
  const originalGeometryDispose = THREE.BufferGeometry.prototype.dispose;
  const originalMaterialDispose = THREE.Material.prototype.dispose;
  const clonedGeometries = [], clonedMaterials = [];
  let calls = 0;
  THREE.BufferGeometry.prototype.clone = function () {
    const clone = originalGeometryClone.call(this); clonedGeometries.push(clone); return clone;
  };
  THREE.Material.prototype.clone = function () {
    if (++calls === 2) throw new Error('simulierter Material-Klonfehler');
    const clone = originalMaterialClone.call(this); clonedMaterials.push(clone); return clone;
  };
  THREE.BufferGeometry.prototype.dispose = function () {
    if (clonedGeometries.includes(this)) this.userData.testDisposed = (this.userData.testDisposed || 0) + 1;
    return originalGeometryDispose.call(this);
  };
  THREE.Material.prototype.dispose = function () {
    if (clonedMaterials.includes(this)) this.userData.testDisposed = (this.userData.testDisposed || 0) + 1;
    return originalMaterialDispose.call(this);
  };
  try {
    assert.throws(() => snapshots.capture([mesh]), /Material-Klonfehler/);
    assert.equal(clonedGeometries[0].userData.testDisposed, 1);
    assert.equal(clonedMaterials[0].userData.testDisposed, 1);
  } finally {
    THREE.BufferGeometry.prototype.clone = originalGeometryClone;
    THREE.Material.prototype.clone = originalMaterialClone;
    THREE.BufferGeometry.prototype.dispose = originalGeometryDispose;
    THREE.Material.prototype.dispose = originalMaterialDispose;
    mesh.geometry.dispose(); mesh.material.forEach(material => material.dispose());
  }
});

test('fehlgeschlagene Benutzerdaten-Kopie gibt den aktuellen Snapshot frei', () => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  mesh.userData.circular = mesh.userData;
  const originalDispose = THREE.BufferGeometry.prototype.dispose;
  let disposed = 0;
  THREE.BufferGeometry.prototype.dispose = function () {
    if (this !== mesh.geometry) disposed += 1;
    return originalDispose.call(this);
  };
  try {
    assert.throws(() => snapshots.capture([mesh]), /circular|cyclic/i);
    assert.equal(disposed, 1);
  } finally {
    THREE.BufferGeometry.prototype.dispose = originalDispose;
    mesh.geometry.dispose(); mesh.material.dispose();
  }
});
