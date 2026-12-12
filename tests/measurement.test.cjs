const test = require('node:test');
const assert = require('node:assert/strict');
const measurement = require('../src/measurement.js');

test('measures full 3D distance, not only the XY projection', () => {
  assert.equal(measurement.distance([0, 0, 0], [3, 4, 12]), 13);
  assert.equal(measurement.distance({ x: 1, y: 2, z: 3 }, { x: 1, y: 2, z: 8 }), 5);
});

test('rejects incomplete and non-finite coordinates', () => {
  assert.throws(() => measurement.distance([0, 0], [1, 2, 3]), /Koordinaten/);
  assert.throws(() => measurement.distance([0, 0, NaN], [1, 2, 3]), /Koordinaten/);
});

test('creates immutable measurement records with midpoint', () => {
  const result = measurement.createMeasurement([0, 2, 4], [6, 8, 10]);
  assert.ok(Math.abs(result.distanceMM - Math.sqrt(10800)) < 1e-10);
  assert.deepEqual(result.midpoint, [3, 5, 7]);
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.start), true);
});

test('formats all supported display units from a millimetre source value', () => {
  assert.equal(measurement.formatLength(25.4, 'mm'), '25.4 mm');
  assert.equal(measurement.formatLength(25.4, 'cm'), '2.54 cm');
  assert.equal(measurement.formatLength(1250, 'm'), '1.25 m');
  assert.equal(measurement.formatLength(25.4, 'in'), '1 in');
});

test('rejects invalid values and unsupported units', () => {
  assert.throws(() => measurement.formatLength(-1), /nicht negative/);
  assert.throws(() => measurement.formatLength(Infinity), /nicht negative/);
  assert.throws(() => measurement.formatLength(10, 'ft'), /Unbekannte Messeinheit/);
});

test('calculates a three-point 3D angle', () => {
  assert.equal(measurement.angle([1,0,0],[0,0,0],[0,1,0]),90);
  assert.equal(measurement.angle([-1,0,0],[0,0,0],[1,0,0]),180);
  assert.throws(()=>measurement.angle([0,0,0],[0,0,0],[1,0,0]),/zusammenfallen/);
});
test('calculates a circle in an arbitrary 3D plane from three non-collinear points', () => {
  const circle=measurement.createCircleMeasurement([1,0,0],[0,1,0],[-1,0,0]);
  assert.ok(Math.abs(circle.radiusMM-10)<1e-9);
  assert.ok(Math.abs(circle.diameterMM-20)<1e-9);
  assert.deepEqual(circle.center,[0,0,0]);
  assert.throws(()=>measurement.createCircleMeasurement([0,0,0],[1,0,0],[2,0,0]),/Geraden/);
});
test('formats angles in degrees', () => {
  assert.equal(measurement.formatAngle(90),'90°');
  assert.throws(()=>measurement.formatAngle(181),/zwischen/);
});
