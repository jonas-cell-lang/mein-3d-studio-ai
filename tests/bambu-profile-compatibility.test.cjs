const test = require('node:test');
const assert = require('node:assert/strict');
const { checkProfileCompatibility, checkSelection } = require('../src/bambu-profile-compatibility.js');

const machine = { type: 'machine', name: 'Bambu Lab A1 0.4 nozzle', inherits: 'Bambu Lab A1' };

test('profile compatibility accepts exact machine name and inherited machine name', () => {
  assert.equal(checkProfileCompatibility(machine, {
    type: 'filament', compatiblePrinters: ['Bambu Lab A1 0.4 nozzle']
  }).status, 'compatible');
  assert.equal(checkProfileCompatibility(machine, {
    type: 'process', compatiblePrinters: ['Bambu Lab A1']
  }).status, 'compatible');
});

test('profile compatibility rejects an explicit printer mismatch', () => {
  const result = checkProfileCompatibility(machine, {
    type: 'filament', compatiblePrinters: ['Bambu Lab P1S 0.4 nozzle']
  });
  assert.equal(result.status, 'incompatible');
});

test('conditional compatibility is reported as unknown, never guessed', () => {
  const result = checkProfileCompatibility(machine, {
    type: 'process', compatiblePrinters: [],
    compatiblePrintersCondition: 'printer_model == \\"A1\\"'
  });
  assert.equal(result.status, 'unknown');
});

test('profiles without printer restrictions are accepted as unrestricted', () => {
  assert.equal(checkProfileCompatibility(machine, {
    type: 'filament', compatiblePrinters: [], compatiblePrintersCondition: ''
  }).status, 'compatible');
});

test('inherited profiles are not declared fully compatible from partial metadata', () => {
  const result = checkProfileCompatibility(machine, {
    type: 'filament', inherits: 'Generic PLA @base',
    compatiblePrinters: ['Bambu Lab A1 0.4 nozzle']
  });
  assert.equal(result.status, 'unknown');
});

test('selection aggregates process and filament checks conservatively', () => {
  const result = checkSelection(machine,
    { type: 'process', compatiblePrinters: ['Bambu Lab A1 0.4 nozzle'] },
    [{ type: 'filament', compatiblePrinters: ['Bambu Lab P1S 0.4 nozzle'] }]
  );
  assert.equal(result.status, 'incompatible');
  assert.equal(result.checks.length, 2);
});

test('missing machine or wrong profile type stays unknown', () => {
  assert.equal(checkProfileCompatibility(null, { type: 'filament' }).status, 'unknown');
  assert.equal(checkProfileCompatibility(machine, { type: 'machine' }).status, 'unknown');
});
