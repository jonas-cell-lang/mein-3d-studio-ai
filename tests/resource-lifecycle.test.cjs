const test = require('node:test');
const assert = require('node:assert/strict');
const resources = require('../src/resource-lifecycle.js');

function trackedResource() {
  return { disposeCalls: 0, dispose() { this.disposeCalls += 1; } };
}

test('beim Löschen bleibt gemeinsam genutzte Geometrie erhalten', () => {
  const geometry = trackedResource();
  const materialA = trackedResource();
  const materialB = trackedResource();
  const first = { geometry, material: materialA };
  const second = { geometry, material: materialB };
  resources.disposeIfUnused(first, [second]);
  assert.equal(geometry.disposeCalls, 0);
  assert.equal(materialA.disposeCalls, 1);
  assert.equal(materialB.disposeCalls, 0);
  resources.disposeIfUnused(second, []);
  assert.equal(geometry.disposeCalls, 1);
  assert.equal(materialB.disposeCalls, 1);
});

test('Material-Arrays berücksichtigen gemeinsam genutzte Einträge', () => {
  const geometry = trackedResource();
  const sharedMaterial = trackedResource();
  const uniqueMaterial = trackedResource();
  const first = { geometry, material: [sharedMaterial, uniqueMaterial] };
  const second = { geometry: trackedResource(), material: [sharedMaterial] };
  resources.disposeIfUnused(first, [second]);
  assert.equal(geometry.disposeCalls, 1);
  assert.equal(uniqueMaterial.disposeCalls, 1);
  assert.equal(sharedMaterial.disposeCalls, 0);
  resources.disposeIfUnused(second, []);
  assert.equal(sharedMaterial.disposeCalls, 1);
});

test('doppelte Materialreferenzen werden nur einmal freigegeben', () => {
  const geometry = trackedResource();
  const material = trackedResource();
  resources.disposeIfUnused({ geometry, material: [material, material] }, []);
  assert.equal(geometry.disposeCalls, 1);
  assert.equal(material.disposeCalls, 1);
});

test('ein Freigabefehler verhindert nicht die Freigabe weiterer Ressourcen', () => {
  const geometry = {
    disposeCalls: 0,
    dispose() { this.disposeCalls += 1; throw new Error('Geometrie konnte nicht freigegeben werden'); }
  };
  const firstMaterial = {
    disposeCalls: 0,
    dispose() { this.disposeCalls += 1; throw new Error('Material konnte nicht freigegeben werden'); }
  };
  const secondMaterial = trackedResource();
  resources.disposeIfUnused({ geometry, material: [firstMaterial, secondMaterial] }, []);
  assert.equal(geometry.disposeCalls, 1);
  assert.equal(firstMaterial.disposeCalls, 1);
  assert.equal(secondMaterial.disposeCalls, 1);
});
