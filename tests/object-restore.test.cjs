const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const objectRestore = require('../src/object-restore.js');

function makeSnapshot(materials) {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  return {
    geometry,
    material: materials,
    position: new THREE.Vector3(),
    rotation: new THREE.Euler(),
    scale: new THREE.Vector3(1, 1, 1),
    userData: { label: 'Testobjekt' }
  };
}

test('Undo/Redo stellt Geometrie, Material-Array und Objektzustand wieder her', () => {
  const sourceMaterials = [
    new THREE.MeshStandardMaterial({ color: 0xff0000 }),
    new THREE.MeshStandardMaterial({ color: 0x00ff00 })
  ];
  const snapshot = makeSnapshot(sourceMaterials);
  const restored = objectRestore.restore(snapshot, THREE);
  try {
    assert.notEqual(restored.geometry, snapshot.geometry);
    assert.equal(restored.material.length, 2);
    assert.notEqual(restored.material[0], sourceMaterials[0]);
    assert.equal(restored.userData.label, 'Testobjekt');
  } finally {
    restored.geometry.dispose();
    restored.material.forEach(material => material.dispose());
    snapshot.geometry.dispose();
    sourceMaterials.forEach(material => material.dispose());
  }
});

test('Fehler beim Klonen eines späteren Materials gibt Geometrie und frühere Klone frei', () => {
  const first = new THREE.MeshStandardMaterial();
  const second = new THREE.MeshStandardMaterial();
  const snapshot = makeSnapshot([first, second]);
  const originalClone = second.clone;
  const originalGeometryDispose = THREE.BufferGeometry.prototype.dispose;
  const originalMaterialDispose = THREE.Material.prototype.dispose;
  let geometryDisposals = 0;
  let materialDisposals = 0;
  let firstClone = null;
  const firstCloneMethod = first.clone;
  first.clone = function () {
    firstClone = firstCloneMethod.call(this);
    return firstClone;
  };
  second.clone = () => { throw new Error('simulierter Material-Klonfehler'); };
  THREE.BufferGeometry.prototype.dispose = function () {
    geometryDisposals += 1;
    return originalGeometryDispose.call(this);
  };
  THREE.Material.prototype.dispose = function () {
    materialDisposals += 1;
    return originalMaterialDispose.call(this);
  };
  try {
    assert.throws(() => objectRestore.restore(snapshot, THREE), /simulierter Material-Klonfehler/);
    assert.equal(geometryDisposals, 1);
    assert.equal(materialDisposals, 1);
  } finally {
    first.clone = firstCloneMethod;
    second.clone = originalClone;
    THREE.BufferGeometry.prototype.dispose = originalGeometryDispose;
    THREE.Material.prototype.dispose = originalMaterialDispose;
    snapshot.geometry.dispose();
    first.dispose();
    second.dispose();
    firstClone?.dispose();
  }
});

test('Fehler beim Kopieren von userData gibt alle geklonten Ressourcen frei', () => {
  const material = new THREE.MeshStandardMaterial();
  const snapshot = makeSnapshot(material);
  snapshot.userData = {};
  snapshot.userData.circular = snapshot.userData;
  const originalGeometryDispose = THREE.BufferGeometry.prototype.dispose;
  const originalMaterialDispose = THREE.Material.prototype.dispose;
  let geometryDisposals = 0;
  let materialDisposals = 0;
  THREE.BufferGeometry.prototype.dispose = function () {
    geometryDisposals += 1;
    return originalGeometryDispose.call(this);
  };
  THREE.Material.prototype.dispose = function () {
    materialDisposals += 1;
    return originalMaterialDispose.call(this);
  };
  try {
    assert.throws(() => objectRestore.restore(snapshot, THREE), /circular|circular structure/i);
    assert.equal(geometryDisposals, 1);
    assert.equal(materialDisposals, 1);
  } finally {
    THREE.BufferGeometry.prototype.dispose = originalGeometryDispose;
    THREE.Material.prototype.dispose = originalMaterialDispose;
    snapshot.geometry.dispose();
    material.dispose();
  }
});

test('gemeinsam referenzierte Materialien bleiben nach Undo/Redo gemeinsam', () => {
  const sharedMaterial = new THREE.MeshStandardMaterial({ color: 0x336699 });
  const snapshot = makeSnapshot([sharedMaterial, sharedMaterial]);
  const restored = objectRestore.restore(snapshot, THREE);
  try {
    assert.equal(restored.material[0], restored.material[1]);
    assert.notEqual(restored.material[0], sharedMaterial);
  } finally {
    restored.geometry.dispose();
    restored.material[0].dispose();
    snapshot.geometry.dispose();
    sharedMaterial.dispose();
  }
});

test('RestoreMany erhält gemeinsame Geometrien und Materialien über mehrere Objekte', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const sharedMaterial = new THREE.MeshStandardMaterial();
  const first = makeSnapshot(sharedMaterial);
  const second = makeSnapshot([sharedMaterial, sharedMaterial]);
  first.geometry.dispose();
  second.geometry.dispose();
  first.geometry = geometry;
  second.geometry = geometry;
  const restored = objectRestore.restoreMany([first, second], THREE);
  try {
    assert.equal(restored[0].geometry, restored[1].geometry);
    assert.equal(restored[0].material, restored[1].material[0]);
    assert.equal(restored[1].material[0], restored[1].material[1]);
  } finally {
    restored[0].geometry.dispose();
    restored[0].material.dispose();
    geometry.dispose();
    sharedMaterial.dispose();
  }
});

test('RestoreMany gibt gemeinsame Klone bei einem späteren Fehler nur einmal frei', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial();
  const first = makeSnapshot(material);
  const second = makeSnapshot(null);
  first.geometry.dispose();
  second.geometry.dispose();
  first.geometry = geometry;
  second.geometry = geometry;
  second.material = null;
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
    assert.throws(() => objectRestore.restoreMany([first, second], THREE), /ungültiges Material/);
    assert.equal(geometryDisposals, 1);
    assert.equal(materialDisposals, 1);
  } finally {
    THREE.BufferGeometry.prototype.dispose = originalGeometryDispose;
    THREE.Material.prototype.dispose = originalMaterialDispose;
    geometry.dispose();
    material.dispose();
  }
});
