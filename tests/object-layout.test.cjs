const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateDeltas } = require('../src/object-layout.js');

const box = (min, max) => ({ min: { x: min }, max: { x: max } });
const close = (actual, expected, message) => assert.ok(
  Math.abs(actual - expected) < 1e-9,
  (message || 'Wert stimmt nicht') + ': erwartet ' + expected + ', erhalten ' + actual
);

test('richtet Unterkanten an der ersten Auswahl aus', () => {
  assert.deepEqual(calculateDeltas([box(0, 2), box(5, 8), box(-3, 1)], {
    axis: 'x', operation: 'align', mode: 'min', reference: 'first'
  }), [0, -5, 3]);
});

test('richtet Oberkanten an der gemeinsamen äusseren Oberkante aus', () => {
  assert.deepEqual(calculateDeltas([box(0, 2), box(5, 8), box(-3, 1)], {
    axis: 'x', operation: 'align', mode: 'max', reference: 'common'
  }), [6, 0, 7]);
});

test('richtet Mittelpunkte am gemeinsamen Gesamtmittelpunkt aus', () => {
  const deltas = calculateDeltas([box(0, 2), box(8, 12), box(-4, 0)], {
    axis: 'x', operation: 'align', mode: 'center', reference: 'common'
  });
  assert.deepEqual(deltas, [3, -6, 6]);
});

test('erste Auswahl bleibt beim Referenz-Ausrichten unverändert', () => {
  const deltas = calculateDeltas([box(10, 14), box(-2, 2)], {
    axis: 'x', operation: 'align', mode: 'center', reference: 'first'
  });
  assert.deepEqual(deltas, [0, 12]);
});

test('verteilt drei unterschiedlich breite Objekte mit gleichen Lücken', () => {
  const deltas = calculateDeltas([box(0, 2), box(10, 14), box(18, 20)], {
    axis: 'x', operation: 'distribute'
  });
  assert.deepEqual(deltas, [0, -2, 0]);
  const placed = [[0, 2], [10 + deltas[1], 14 + deltas[1]], [18, 20]];
  close(placed[1][0] - placed[0][1], 6);
  close(placed[2][0] - placed[1][1], 6);
});

test('verteilt bei nicht sortierter Auswahl anhand der tatsächlichen Position', () => {
  const deltas = calculateDeltas([box(18, 20), box(0, 2), box(10, 14)], {
    axis: 'x', operation: 'distribute'
  });
  assert.deepEqual(deltas, [0, 0, -2]);
});

test('verteilt zwei Objekte ohne ihre Endpositionen zu verändern', () => {
  assert.deepEqual(calculateDeltas([box(0, 2), box(8, 10)], {
    axis: 'x', operation: 'distribute'
  }), [0, 0]);
});

test('ordnet Objekte mit einem vorgegebenen festen Abstand an', () => {
  assert.deepEqual(calculateDeltas([box(10, 12), box(-4, -1), box(3, 5)], {
    axis: 'x', operation: 'gap', gap: 2
  }), [-5, 0, -2]);
});

test('fester Abstand darf null sein und lässt Objekte direkt aneinanderliegen', () => {
  assert.deepEqual(calculateDeltas([box(0, 2), box(5, 7)], {
    axis: 'x', operation: 'gap', gap: 0
  }), [0, -3]);
});

test('verhindert eine Verteilung, wenn die Objekte nicht in den Aussenabstand passen', () => {
  assert.throws(() => calculateDeltas([box(0, 5), box(2, 8), box(7, 10)], {
    axis: 'x', operation: 'distribute'
  }), /nicht genug Platz/);
});

test('akzeptiert numerische Rundungstoleranz bei nahezu null Lücken', () => {
  const deltas = calculateDeltas([box(0, 5), box(5 - 1e-10, 8)], {
    axis: 'x', operation: 'distribute', overlapTolerance: 1e-8
  });
  assert.equal(deltas.length, 2);
});

test('weist ungültige Achsen, Aktionen, Modi und Referenzen zurück', () => {
  assert.throws(() => calculateDeltas([box(0, 1), box(2, 3)], {
    axis: 'q', operation: 'align', mode: 'min', reference: 'first'
  }), /[Aa]chse/);
  assert.throws(() => calculateDeltas([box(0, 1), box(2, 3)], {
    axis: 'x', operation: 'unknown'
  }), /aktion/i);
  assert.throws(() => calculateDeltas([box(0, 1), box(2, 3)], {
    axis: 'x', operation: 'align', mode: 'side', reference: 'first'
  }), /Referenz/);
  assert.throws(() => calculateDeltas([box(0, 1), box(2, 3)], {
    axis: 'x', operation: 'align', mode: 'min', reference: 'last'
  }), /Referenz/);
});

test('weist fehlende, nicht endliche oder vertauschte Grenzen zurück', () => {
  assert.throws(() => calculateDeltas([box(0, 1)], { axis: 'x', operation: 'distribute' }), /zwei/);
  assert.throws(() => calculateDeltas([box(0, 1), { min: {}, max: {} }], { axis: 'x', operation: 'distribute' }), /grenzen/i);
  assert.throws(() => calculateDeltas([box(0, 1), box(4, 3)], { axis: 'x', operation: 'distribute' }), /grenzen/i);
  assert.throws(() => calculateDeltas([box(0, 1), box(2, Infinity)], { axis: 'x', operation: 'distribute' }), /grenzen/i);
});

test('weist negative und nicht endliche feste Abstände zurück', () => {
  for (const gap of [-1, NaN, Infinity]) {
    assert.throws(() => calculateDeltas([box(0, 1), box(2, 3)], {
      axis: 'x', operation: 'gap', gap
    }), /Abstand/);
  }
});


test('Spiegelung bricht bei nicht invertierbarer Elternmatrix ohne Teiländerung ab', () => {
  const THREE = require('three');
  const { reflectObjectInWorldPlane } = require('../src/object-layout.js');
  const parent = new THREE.Group();
  parent.scale.set(0, 2, 3);
  const object = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), new THREE.MeshBasicMaterial());
  parent.add(object);
  object.position.set(2, 3, 4);
  object.scale.set(1.2, 0.8, 1.1);
  parent.updateMatrixWorld(true);
  const before = {
    position: object.position.clone(),
    quaternion: object.quaternion.clone(),
    scale: object.scale.clone()
  };

  assert.throws(() => reflectObjectInWorldPlane(object, 'x', 0, THREE), /nicht invertierbaren/);
  assert.ok(object.position.distanceTo(before.position) < 1e-12);
  assert.ok(object.quaternion.angleTo(before.quaternion) < 1e-12);
  assert.ok(object.scale.distanceTo(before.scale) < 1e-12);
});

test('Spiegelung unter gedrehter, nicht uniform skalierter Gruppe bleibt endlich', () => {
  const THREE = require('three');
  const { reflectObjectInWorldPlane } = require('../src/object-layout.js');
  const parent = new THREE.Group();
  parent.rotation.z = Math.PI / 4;
  parent.scale.set(2, 3, 1);
  const object = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), new THREE.MeshBasicMaterial());
  parent.add(object);
  object.position.set(2, 1, 0);
  parent.updateMatrixWorld(true);
  const before = object.getWorldPosition(new THREE.Vector3());

  assert.doesNotThrow(() => reflectObjectInWorldPlane(object, 'x', 0, THREE));
  const after = object.getWorldPosition(new THREE.Vector3());
  assert.ok(after.distanceTo(new THREE.Vector3(-before.x, before.y, before.z)) < 1e-8);
  assert.ok([object.position.x, object.position.y, object.position.z,
    object.quaternion.x, object.quaternion.y, object.quaternion.z, object.quaternion.w,
    object.scale.x, object.scale.y, object.scale.z].every(Number.isFinite));
});


test('Weltachsenverschiebung bleibt unter gedrehter und ungleich skalierter Gruppe korrekt', () => {
  const THREE = require('three');
  const { applyWorldDelta } = require('../src/object-layout.js');
  const parent = new THREE.Group();
  parent.rotation.z = Math.PI / 3;
  parent.scale.set(2, 3, 1);
  const object = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  parent.add(object);
  object.position.set(2, -1, 0.5);
  parent.updateMatrixWorld(true);
  const before = object.getWorldPosition(new THREE.Vector3());

  applyWorldDelta(object, 'x', 7, THREE);

  const after = object.getWorldPosition(new THREE.Vector3());
  close(after.x - before.x, 7);
  close(after.y - before.y, 0);
  close(after.z - before.z, 0);
});

test('Weltachsenverschiebung weist singuläre Elternmatrix ohne Teiländerung zurück', () => {
  const THREE = require('three');
  const { applyWorldDelta } = require('../src/object-layout.js');
  const parent = new THREE.Group();
  parent.scale.set(0, 2, 3);
  const object = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  parent.add(object);
  object.position.set(2, 3, 4);
  parent.updateMatrixWorld(true);
  const before = object.position.clone();

  assert.throws(() => applyWorldDelta(object, 'x', 5, THREE), /nicht invertierbaren/);
  assert.ok(object.position.distanceTo(before) < 1e-12);
});
