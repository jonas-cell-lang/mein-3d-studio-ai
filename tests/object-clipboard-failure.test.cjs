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
    () => clipboard.paste([{ placeholder: true }], {}, restoreApi, 0.3),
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
