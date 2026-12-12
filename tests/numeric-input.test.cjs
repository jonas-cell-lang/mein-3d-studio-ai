const test = require('node:test');
const assert = require('node:assert/strict');
const numeric = require('../src/numeric-input.js');

test('Längeneingaben akzeptieren mm, cm, m und Zoll und geben mm zurück', () => {
  assert.equal(numeric.parse('25 mm', { unit: 'mm' }), 25);
  assert.equal(numeric.parse('2,5 cm', { unit: 'mm' }), 25);
  assert.equal(numeric.parse('0.025 m', { unit: 'mm' }), 25);
  assert.equal(numeric.parse('1 in', { unit: 'mm' }), 25.4);
  assert.equal(numeric.parse('1 inch', { unit: 'mm' }), 25.4);
});

test('Dezimal-Komma, negative Werte und wissenschaftliche Schreibweise bleiben gültig', () => {
  assert.equal(numeric.parse('-2,75', { unit: 'mm' }), -2.75);
  assert.equal(numeric.parse('1.2e2 mm', { unit: 'mm' }), 120);
  assert.equal(numeric.parse('−3', { unit: 'deg' }), -3);
});

test('Winkel und Prozent akzeptieren nur passende Einheiten', () => {
  assert.equal(numeric.parse('90°', { unit: 'deg' }), 90);
  assert.equal(numeric.parse('12.5 deg', { unit: 'deg' }), 12.5);
  assert.equal(numeric.parse('150 %', { unit: '%' }), 150);
  assert.throws(() => numeric.parse('2 cm', { unit: 'deg' }), /erwartet/);
  assert.throws(() => numeric.parse('90°', { unit: 'mm' }), /erwartet/);
});

test('Ungültige, leere und unbekannte Eingaben werden sicher abgewiesen', () => {
  for (const value of ['', '   ', '1,2,3', 'NaN', 'Infinity', '12 furlong']) {
    assert.throws(() => numeric.parse(value, { unit: 'mm' }));
  }
});

test('Eine Einheit darf nicht unbemerkt auf eine andere physikalische Grösse angewendet werden', () => {
  assert.throws(() => numeric.parse('20%', { unit: 'mm' }), /erwartet/);
  assert.throws(() => numeric.parse('20 mm', { unit: '%' }), /erwartet/);
});
