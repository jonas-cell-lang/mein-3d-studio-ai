const test = require('node:test');
const assert = require('node:assert/strict');
const clipboard = require('../src/object-clipboard.js');

test('Einfügefehler gibt gemeinsam verwendete Ressourcen genau einmal frei', () => {
  let geometryDisposals = 0;
  let materialDisposals = 0;
  const geometry = { dispose() { geometryDisposals += 1; } };
  const material = { dispose() { materialDisposals += 1; } };
  const failingPosition = {};
  Object.defineProperty(failingPosition, 'x', {
    get() { return 0; },
    set() { throw new Error('simulierter Transformationsfehler'); }
  });
  const copies = [
    { geometry, material, position: failingPosition, userData: {} },
    { geometry, material, position: { x: 0 }, userData: {} }
  ];
  const restoreApi = { restoreMany() { return copies; } };

  assert.throws(
    () => clipboard.paste([{ placeholder: true }, { placeholder: true }], {}, restoreApi, 0.3),
    /simulierter Transformationsfehler/
  );
  assert.equal(geometryDisposals, 1);
  assert.equal(materialDisposals, 1);
});

test('Ungültiger Versatz startet keine Wiederherstellung', () => {
  let restoreCalls = 0;
  const restoreApi = { restoreMany() { restoreCalls += 1; return []; } };
  assert.throws(
    () => clipboard.paste([{ placeholder: true }], {}, restoreApi, Infinity),
    /keine gültigen Objekte/
  );
  assert.equal(restoreCalls, 0);
});


test('Paste-Rollback versucht alle Ressourcen auch nach einem Dispose-Fehler freizugeben', () => {
  let secondGeometryDisposals = 0;
  let materialDisposals = 0;
  const firstGeometry = { dispose() { throw new Error('Geometrie nicht freigebbar'); } };
  const secondGeometry = { dispose() { secondGeometryDisposals += 1; } };
  const material = { dispose() { materialDisposals += 1; } };
  const copies = [
    { geometry: firstGeometry, material, position: { x: 0 }, userData: {} },
    { geometry: secondGeometry, material, position: { x: 0 }, userData: {} },
    { geometry: secondGeometry, material, position: { x: 0 }, userData: {} }
  ];
  const restoreApi = { restoreMany() { return copies; } };
  const brokenPosition = {};
  Object.defineProperty(brokenPosition, 'x', {
    get() { return 0; },
    set() { throw new Error('Transformationsfehler'); }
  });
  copies[0].position = brokenPosition;

  assert.throws(
    () => clipboard.paste([{ placeholder: true }, { placeholder: true }, { placeholder: true }], {}, restoreApi, 0.3),
    /Transformationsfehler/
  );
  assert.equal(secondGeometryDisposals, 1, 'gemeinsame Geometrie wird nur einmal freigegeben');
  assert.equal(materialDisposals, 1, 'gemeinsames Material wird nur einmal freigegeben');
});


test('Unvollständige Paste-Ergebnisse werden vor dem Einfügen abgewiesen und bereinigt', () => {
  let geometryDisposals = 0;
  let materialDisposals = 0;
  const geometry = { dispose() { geometryDisposals += 1; } };
  const material = { dispose() { materialDisposals += 1; } };
  const restoreApi = {
    restoreMany() {
      return [{ geometry, material, position: { x: 0 }, userData: {} }];
    }
  };

  assert.throws(
    () => clipboard.paste([{ id: 1 }, { id: 2 }], {}, restoreApi, 0.3),
    /keine vollständige Objektgruppe/
  );
  assert.equal(geometryDisposals, 1);
  assert.equal(materialDisposals, 1);
});

test('Objekt ohne userData wird abgewiesen und seine Ressourcen werden freigegeben', () => {
  let geometryDisposals = 0;
  let materialDisposals = 0;
  const geometry = { dispose() { geometryDisposals += 1; } };
  const material = { dispose() { materialDisposals += 1; } };
  const restoreApi = {
    restoreMany() {
      return [{ geometry, material, position: { x: 0 }, userData: null }];
    }
  };

  assert.throws(
    () => clipboard.paste([{ id: 1 }], {}, restoreApi, 0.3),
    /Objekt ist unvollständig/
  );
  assert.equal(geometryDisposals, 1);
  assert.equal(materialDisposals, 1);
});
