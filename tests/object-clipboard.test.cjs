const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const snapshots = require('../src/object-snapshot.js');
const restore = require('../src/object-restore.js');
const clipboard = require('../src/object-clipboard.js');

test('Zwischenablage bewahrt gemeinsame Geometrien und Materialien beim Einfügen', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial();
  const first = new THREE.Mesh(geometry, material);
  const second = new THREE.Mesh(geometry, [material, material]);
  first.userData = { label: 'Teil A', groupId: 'group-old', occtShapeId: 12 };
  second.userData = { label: 'Teil B', geometryKernel: 'occt-wasm' };
  const captured = clipboard.capture([first, second], snapshots);
  const copies = clipboard.paste(captured, THREE, restore, 0.25);
  try {
    assert.equal(copies[0].geometry, copies[1].geometry);
    assert.equal(copies[0].material, copies[1].material[0]);
    assert.equal(copies[1].material[0], copies[1].material[1]);
    assert.equal(copies[0].userData.groupId, undefined);
    assert.equal(copies[0].userData.occtShapeId, undefined);
    assert.equal(copies[1].userData.geometryKernel, 'three-mesh-fallback');
    assert.equal(copies[0].position.x, 0.25);
  } finally {
    clipboard.dispose(captured, snapshots);
    snapshots.disposeSnapshot(copies);
    geometry.dispose();
    material.dispose();
  }
});

test('Ersetzen eines Zwischenablageinhalts gibt alte Ressourcen frei', () => {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial();
  const object = new THREE.Mesh(geometry, material);
  const first = clipboard.capture([object], snapshots);
  const firstGeometry = first[0].geometry;
  const firstMaterial = first[0].material;
  let geometryDisposals = 0;
  let materialDisposals = 0;
  const gd = firstGeometry.dispose.bind(firstGeometry);
  const md = firstMaterial.dispose.bind(firstMaterial);
  firstGeometry.dispose = () => { geometryDisposals += 1; gd(); };
  firstMaterial.dispose = () => { materialDisposals += 1; md(); };
  const second = clipboard.capture([object], snapshots);
  clipboard.dispose(first, snapshots);
  try {
    assert.equal(geometryDisposals, 1);
    assert.equal(materialDisposals, 1);
  } finally {
    clipboard.dispose(second, snapshots);
    geometry.dispose();
    material.dispose();
  }
});

test('leere oder ungültige Zwischenablage wird kontrolliert abgelehnt', () => {
  assert.throws(() => clipboard.paste([], THREE, restore), /keine gültigen Objekte/);
  assert.throws(() => clipboard.capture([], null), /nicht erfassen/);
});


test('Neuer Clipboard-Inhalt wird auch bei Freigabefehler des alten Inhalts übernommen', () => {
  const oldItems = [{ geometry: {}, material: {} }];
  const nextItems = [{ geometry: {}, material: {} }];
  const snapshotApi = {
    disposeSnapshot() { throw new Error('simulierter Freigabefehler'); }
  };

  assert.doesNotThrow(() => clipboard.replace(oldItems, nextItems, snapshotApi));
  assert.equal(clipboard.replace([], nextItems, snapshotApi), nextItems);
});

test('Ungültiger neuer Clipboard-Inhalt verändert den bisherigen Inhalt nicht', () => {
  const oldItems = [{ keep: true }];
  let disposeCalls = 0;
  const snapshotApi = { disposeSnapshot() { disposeCalls += 1; } };

  assert.throws(() => clipboard.replace(oldItems, null, snapshotApi), /Neuer Zwischenablageinhalt ist ungültig/);
  assert.equal(disposeCalls, 0);
  assert.equal(oldItems[0].keep, true);
});
