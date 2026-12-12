'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const components = require('../src/component-instances.js');

function mesh(x, label) {
  const geometry = { disposed: 0, clone() { return { ...this }; }, dispose() { this.disposed++; } };
  const material = { disposed: 0, clone() { return { ...this }; }, dispose() { this.disposed++; } };
  return {
    geometry, material, position: { x, y: 0, z: 0, copy(value) { this.x = value.x; this.y = value.y; this.z = value.z; } },
    rotation: { x: 0, y: 0, z: 0, order: 'XYZ', copy(value) { Object.assign(this, value); } },
    scale: { x: 1, y: 1, z: 1, copy(value) { Object.assign(this, value); } },
    userData: { label }
  };
}
class Mesh {
  constructor(geometry, material) {
    this.geometry = geometry; this.material = material;
    this.position = { x: 0, y: 0, z: 0, copy(value) { this.x = value.x; this.y = value.y; this.z = value.z; } };
    this.rotation = { x: 0, y: 0, z: 0, order: 'XYZ', copy(value) { Object.assign(this, value); } };
    this.scale = { x: 1, y: 1, z: 1, copy(value) { Object.assign(this, value); } };
    this.userData = {};
  }
}

test('Komponentendefinition markiert mehrere Gruppenmitglieder nachvollziehbar', () => {
  const objects = [mesh(1, 'A'), mesh(2, 'B')];
  const result = components.createDefinition(objects, { definitionId: 'cmp-demo', instanceId: 'ins-base', name: 'Demo' });
  assert.deepEqual(result, { definitionId: 'cmp-demo', instanceId: 'ins-base', memberCount: 2, name: 'Demo' });
  assert.equal(objects[0].userData.groupId, objects[1].userData.groupId);
  assert.deepEqual(objects.map(object => object.userData.componentMemberIndex), [0, 1]);
  assert.equal(components.validateMetadata(objects.map(object => object.userData)), true);
});

test('neue Instanz teilt Geometrie, besitzt eigenes Material und versetzte unabhängige Transformation', () => {
  const source = [mesh(1, 'A'), mesh(2, 'B')];
  components.createDefinition(source, { definitionId: 'cmp-demo', instanceId: 'ins-base' });
  const copies = components.createInstance(source, { Mesh }, { instanceId: 'ins-copy', offsetX: 3 });
  assert.equal(copies.length, 2);
  assert.equal(copies[0].geometry, source[0].geometry);
  assert.notEqual(copies[0].material, source[0].material);
  assert.equal(copies[0].position.x, 4);
  assert.equal(copies[1].userData.componentInstanceId, 'ins-copy');
  assert.equal(copies[0].userData.groupId, copies[1].userData.groupId);
  assert.equal(components.validateMetadata([...source, ...copies].map(object => object.userData)), true);
});

test('Komponentenkennung und unvollständige Instanzen werden abgewiesen', () => {
  assert.throws(() => components.createDefinition([mesh(0, 'A')], { definitionId: '../unsafe' }), /Ungültige Komponentenkennung/);
  assert.throws(() => components.createInstance([mesh(0, 'A')], { Mesh }), /vollständige Komponenteninstanz/);
  assert.throws(() => components.validateMetadata([
    { componentDefinitionId: 'cmp-a', componentInstanceId: 'ins-a', componentMemberIndex: 0 },
    { componentDefinitionId: 'cmp-a', componentInstanceId: 'ins-b', componentMemberIndex: 1 }
  ]), /nicht alle Teile/);
});

test('Fehler beim Kopieren eines späteren Bauteils lassen die Instanz vollständig unverändert', () => {
  const source = [mesh(0, 'A'), mesh(1, 'B')];
  components.createDefinition(source, { definitionId: 'cmp-atomic', instanceId: 'ins-atomic-source' });
  const instance = components.createInstance(source, { Mesh }, { instanceId: 'ins-atomic-copy' });
  const before = instance.map(object => ({ geometry: object.geometry, definitionId: object.userData.componentDefinitionId,
    instanceId: object.userData.componentInstanceId, index: object.userData.componentMemberIndex }));
  let allocatedGeometry = null;
  instance[0].geometry.clone = () => (allocatedGeometry = {
    disposed: 0, dispose() { this.disposed += 1; }
  });
  instance[1].geometry.clone = () => { throw new Error('clone failure'); };
  assert.throws(() => components.makeUnique(instance), /clone failure/);
  assert.equal(allocatedGeometry.disposed, 1, 'Vorher kopierte Geometrie wurde bei Abbruch nicht freigegeben');
  instance.forEach((object, index) => {
    assert.equal(object.geometry, before[index].geometry);
    assert.equal(object.userData.componentDefinitionId, before[index].definitionId);
    assert.equal(object.userData.componentInstanceId, before[index].instanceId);
    assert.equal(object.userData.componentMemberIndex, before[index].index);
  });
});

test('Komponente eigenständig machen trennt Geometrie und Kennungen von der Quellinstanz', () => {
  const source = [mesh(0, 'A'), mesh(1, 'B')];
  components.createDefinition(source, { definitionId: 'cmp-source', instanceId: 'ins-source' });
  const instance = components.createInstance(source, { Mesh }, { instanceId: 'ins-copy' });
  const originalGeometry = instance.map(object => object.geometry);
  const unique = components.makeUnique(instance, { definitionId: 'cmp-unique', instanceId: 'ins-unique' });
  assert.equal(unique.definitionId, 'cmp-unique');
  assert.equal(unique.instanceId, 'ins-unique');
  assert.equal(unique.memberCount, 2);
  assert.deepEqual(instance.map(object => object.userData.componentMemberIndex), [0, 1]);
  assert.equal(instance[0].userData.componentDefinitionId, 'cmp-unique');
  assert.equal(instance[0].userData.componentInstanceId, 'ins-unique');
  assert.notEqual(instance[0].geometry, source[0].geometry);
  assert.notEqual(instance[1].geometry, source[1].geometry);
  assert.notEqual(instance[0].geometry, originalGeometry[0]);
  assert.notEqual(instance[1].geometry, originalGeometry[1]);
  assert.equal(source[0].geometry.disposed, 0);
  assert.equal(source[1].geometry.disposed, 0);
});

test('make unique lehnt unvollständige Instanzen ohne Änderungen ab', () => {
  const source = [mesh(0, 'A'), mesh(1, 'B')];
  components.createDefinition(source, { definitionId: 'cmp-complete', instanceId: 'ins-complete' });
  const instance = components.createInstance(source, { Mesh }, { instanceId: 'ins-partial' });
  const before = instance.map(object => ({ geometry: object.geometry, ...object.userData }));
  assert.throws(() => components.makeUnique([instance[1]]), /unvollständig/);
  assert.deepEqual(instance.map(object => object.geometry), before.map(item => item.geometry));
  assert.equal(instance[0].userData.componentDefinitionId, before[0].componentDefinitionId);
  assert.equal(instance[0].userData.componentMemberCount, 2);
});

test('Roundtrip-Verknüpfung teilt Geometrie nur innerhalb gleicher Definition und Mitgliedsnummer', () => {
  const a = mesh(0, 'A'), b = mesh(1, 'A copy'), unrelated = mesh(2, 'Unrelated');
  Object.assign(a.userData, { componentDefinitionId: 'cmp-a', componentInstanceId: 'ins-1', componentMemberIndex: 0 });
  Object.assign(b.userData, { componentDefinitionId: 'cmp-a', componentInstanceId: 'ins-2', componentMemberIndex: 0 });
  Object.assign(unrelated.userData, { componentDefinitionId: 'cmp-b', componentInstanceId: 'ins-1', componentMemberIndex: 0 });
  components.relinkSharedGeometry([a, b, unrelated]);
  assert.equal(a.geometry, b.geometry);
  assert.notEqual(a.geometry, unrelated.geometry);
  assert.equal(b.geometry.disposed, 0);
});

test('nicht eingesetzte Instanzen geben eigene Materialien frei, aber behalten geteilte Geometrie', () => {
  const source = [mesh(0, 'A')];
  components.createDefinition(source, { definitionId: 'cmp-clean', instanceId: 'ins-source' });
  const copies = components.createInstance(source, { Mesh }, { instanceId: 'ins-clean' });
  const sharedGeometry = copies[0].geometry;
  const clonedMaterial = copies[0].material;
  components.disposeUninserted(copies);
  assert.equal(clonedMaterial.disposed, 1);
  assert.equal(sharedGeometry.disposed, 0);
});

