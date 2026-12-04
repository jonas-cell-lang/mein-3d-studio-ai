const test = require('node:test');
const assert = require('node:assert/strict');
const insertion = require('../src/object-insertion.js');

function makeScene() {
  const children = [];
  return {
    children,
    add(object) { if (!children.includes(object)) children.push(object); },
    remove(object) {
      const index = children.indexOf(object);
      if (index >= 0) children.splice(index, 1);
    }
  };
}

test('Einfügen einer Objektgruppe übernimmt alle Objekte atomar', () => {
  const scene = makeScene();
  const objects = [];
  const copies = [{ id: 1 }, { id: 2 }];
  let disposals = 0;
  const result = insertion.insertMany(copies, scene, objects, {
    disposeSnapshot() { disposals += 1; }
  });
  assert.equal(result, copies);
  assert.deepEqual(scene.children, copies);
  assert.deepEqual(objects, copies);
  assert.equal(disposals, 0);
});

test('Fehler beim zweiten Einfügen rollt Szene und Objektliste vollständig zurück', () => {
  const scene = makeScene();
  const objects = [];
  const copies = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const add = scene.add;
  let additions = 0;
  scene.add = object => {
    additions += 1;
    if (additions === 2) throw new Error('simulierter Szenenfehler');
    add(object);
  };
  let disposed = null;
  const snapshotApi = { disposeSnapshot(items) { disposed = items; } };

  assert.throws(
    () => insertion.insertMany(copies, scene, objects, snapshotApi),
    /simulierter Szenenfehler/
  );
  assert.deepEqual(scene.children, []);
  assert.deepEqual(objects, []);
  assert.equal(disposed, copies);
});

test('Ressourcen bleiben erhalten, wenn die Szene ein Objekt beim Rollback nicht entfernt', () => {
  const scene = makeScene();
  const objects = [];
  const copies = [{ id: 1 }, { id: 2 }];
  const add = scene.add;
  scene.add = object => {
    if (object.id === 2) throw new Error('simulierter Einfügefehler');
    add(object);
  };
  const remove = scene.remove;
  scene.remove = object => {
    if (object.id === 1) throw new Error('Szenenentfernung fehlgeschlagen');
    remove(object);
  };
  let disposals = 0;

  assert.throws(
    () => insertion.insertMany(copies, scene, objects, {
      disposeSnapshot() { disposals += 1; }
    }),
    /simulierter Einfügefehler/
  );
  assert.deepEqual(scene.children, [copies[0]]);
  assert.deepEqual(objects, [copies[0]]);
  assert.equal(disposals, 0);
});

test('Ressourcen bleiben erhalten, wenn remove fehlerfrei zurückkehrt, das Mesh aber hängen bleibt', () => {
  const scene = makeScene();
  const objects = [];
  const copies = [{ id: 1 }, { id: 2 }];
  const add = scene.add;
  scene.add = object => {
    if (object.id === 2) throw new Error('simulierter Einfügefehler');
    add(object);
  };
  scene.remove = () => {}; // simuliert ein still fehlgeschlagenes Entfernen
  let disposals = 0;

  assert.throws(
    () => insertion.insertMany(copies, scene, objects, {
      disposeSnapshot() { disposals += 1; }
    }),
    /simulierter Einfügefehler/
  );
  assert.deepEqual(scene.children, [copies[0]]);
  assert.deepEqual(objects, [copies[0]]);
  assert.equal(disposals, 0);
});

test('Doppelte oder bereits eingefügte Objektreferenzen werden vor Änderungen abgewiesen', () => {
  const scene = makeScene();
  const objects = [];
  const duplicate = { id: 1 };
  let disposals = 0;
  const snapshotApi = { disposeSnapshot() { disposals += 1; } };

  assert.throws(
    () => insertion.insertMany([duplicate, duplicate], scene, objects, snapshotApi),
    /nicht sicher eingefügt/
  );
  scene.add(duplicate);
  assert.throws(
    () => insertion.insertMany([duplicate], scene, objects, snapshotApi),
    /nicht sicher eingefügt/
  );
  assert.deepEqual(scene.children, [duplicate]);
  assert.deepEqual(objects, []);
  assert.equal(disposals, 0);
});
