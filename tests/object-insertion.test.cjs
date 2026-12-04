const test = require('node:test');
const assert = require('node:assert/strict');
const insertion = require('../src/object-insertion.js');

test('Einfügen einer Objektgruppe übernimmt alle Objekte', () => {
  const sceneObjects = [];
  const objects = [];
  const scene = {
    add(object) { sceneObjects.push(object); },
    remove(object) { const i = sceneObjects.indexOf(object); if (i >= 0) sceneObjects.splice(i, 1); }
  };
  const copies = [{ id: 1 }, { id: 2 }];
  let disposals = 0;
  const result = insertion.insertMany(copies, scene, objects, {
    disposeSnapshot() { disposals += 1; }
  });
  assert.equal(result, copies);
  assert.deepEqual(sceneObjects, copies);
  assert.deepEqual(objects, copies);
  assert.equal(disposals, 0);
});

test('Fehler beim Einfügen entfernt die gesamte Gruppe und gibt Ressourcen frei', () => {
  const sceneObjects = [];
  const objects = [];
  const copies = [{ id: 1 }, { id: 2 }, { id: 3 }];
  let additions = 0;
  const scene = {
    add(object) {
      additions += 1;
      if (additions === 2) throw new Error('simulierter Szenenfehler');
      sceneObjects.push(object);
    },
    remove(object) {
      const i = sceneObjects.indexOf(object);
      if (i >= 0) sceneObjects.splice(i, 1);
    }
  };
  let disposed = null;
  const snapshotApi = { disposeSnapshot(items) { disposed = items; } };

  assert.throws(
    () => insertion.insertMany(copies, scene, objects, snapshotApi),
    /simulierter Szenenfehler/
  );
  assert.deepEqual(sceneObjects, []);
  assert.deepEqual(objects, []);
  assert.equal(disposed, copies);
});

test('Rollback setzt Aufräumen fort, wenn ein Entfernen fehlschlägt', () => {
  const objects = [];
  const copies = [{ id: 1 }, { id: 2 }];
  const removed = [];
  const scene = {
    add(object) {
      if (object.id === 2) throw new Error('simulierter Einfügefehler');
      sceneObjects.push(object);
    },
    remove(object) {
      if (object.id === 1) throw new Error('Szenenentfernung fehlgeschlagen');
      const index = sceneObjects.indexOf(object);
      if (index >= 0) sceneObjects.splice(index, 1);
      removed.push(object);
    }
  };
  let disposed = 0;
  assert.throws(
    () => insertion.insertMany(copies, scene, objects, {
      disposeSnapshot() { disposed += 1; }
    }),
    /simulierter Einfügefehler/
  );
  assert.deepEqual(objects, [copies[0]], 'Objekt bleibt registriert, wenn die Szene es nicht entfernen konnte');
  assert.deepEqual(sceneObjects, [copies[0]], 'Objekt bleibt in der Szene, wenn remove fehlschlägt');
  assert.deepEqual(removed, [copies[1]], 'Rollback versucht auch nach dem ersten Fehler weitere Entfernungen');
  assert.equal(disposed, 0, 'aktive Ressourcen werden nicht freigegeben');
});
