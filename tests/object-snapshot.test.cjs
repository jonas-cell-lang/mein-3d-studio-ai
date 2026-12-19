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


test('Fehler bei einem späteren Objekt gibt auch frühere Snapshots frei', () => {
  const first = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  const second = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial());
  second.userData.circular = second.userData;
  const originalDispose = THREE.BufferGeometry.prototype.dispose;
  const disposed = [];
  THREE.BufferGeometry.prototype.dispose = function () {
    if (this !== first.geometry && this !== second.geometry) disposed.push(this);
    return originalDispose.call(this);
  };
  try {
    assert.throws(() => snapshots.capture([first, second]), /circular|cyclic/i);
    assert.equal(disposed.length, 2, 'Der Snapshot des ersten und des zweiten Objekts müssen freigegeben sein');
    assert.equal(new Set(disposed).size, 2, 'Jede geklonte Geometrie wird genau einmal freigegeben');
  } finally {
    THREE.BufferGeometry.prototype.dispose = originalDispose;
    first.geometry.dispose(); first.material.dispose();
    second.geometry.dispose(); second.material.dispose();
  }
});

test('ein Fehler beim Freigeben eines Materials verhindert keine weiteren Freigaben', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const first = new THREE.MeshStandardMaterial();
  const second = new THREE.MeshStandardMaterial();
  const originalDispose = THREE.Material.prototype.dispose;
  let secondDisposed = 0;
  THREE.Material.prototype.dispose = function () {
    if (this === first) throw new Error('simulierter Dispose-Fehler');
    if (this === second) secondDisposed += 1;
    return originalDispose.call(this);
  };
  try {
    assert.doesNotThrow(() => snapshots.disposeSnapshot([{ geometry, material: [first, second] }]));
    assert.equal(secondDisposed, 1);
  } finally {
    THREE.Material.prototype.dispose = originalDispose;
    geometry.dispose(); first.dispose(); second.dispose();
  }
});

test('gemeinsame Geometrien und Materialien bleiben über mehrere Objekte erhalten', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const sharedMaterial = new THREE.MeshStandardMaterial();
  const first = new THREE.Mesh(geometry, sharedMaterial);
  const second = new THREE.Mesh(geometry, [sharedMaterial, sharedMaterial]);
  const state = snapshots.capture([first, second]);
  try {
    assert.equal(state[0].geometry, state[1].geometry);
    assert.equal(state[0].material, state[1].material[0]);
    assert.equal(state[1].material[0], state[1].material[1]);
    assert.notEqual(state[0].geometry, geometry);
    assert.notEqual(state[0].material, sharedMaterial);
  } finally {
    snapshots.disposeSnapshot(state);
    geometry.dispose();
    sharedMaterial.dispose();
  }
});

test('Snapshot-Freigabe gibt gemeinsam verwendete Ressourcen nur einmal frei', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial();
  const originalGeometryDispose = THREE.BufferGeometry.prototype.dispose;
  const originalMaterialDispose = THREE.Material.prototype.dispose;
  let geometryDisposals = 0;
  let materialDisposals = 0;
  THREE.BufferGeometry.prototype.dispose = function () {
    if (this === geometry) geometryDisposals += 1;
    return originalGeometryDispose.call(this);
  };
  THREE.Material.prototype.dispose = function () {
    if (this === material) materialDisposals += 1;
    return originalMaterialDispose.call(this);
  };
  try {
    snapshots.disposeSnapshot([
      { geometry, material },
      { geometry, material: [material, material] }
    ]);
    assert.equal(geometryDisposals, 1);
    assert.equal(materialDisposals, 1);
  } finally {
    THREE.BufferGeometry.prototype.dispose = originalGeometryDispose;
    THREE.Material.prototype.dispose = originalMaterialDispose;
    geometry.dispose();
    material.dispose();
  }
});
