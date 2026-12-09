const test = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');

globalThis.THREE = THREE;
globalThis.SILMOUnits = require('../src/units.js');
globalThis.SILMOTolerances = require('../src/tolerances.js');

const { createSTLIO } = require('../src/stl-io.js');
const stl = createSTLIO({
  getObjects: () => [],
  addObject: () => {},
  selectObject: () => {},
  setStatus: () => {}
});

function createWorldUnitCube(x = 0) {
  const geometry = new THREE.BoxGeometry(2, 2, 2).toNonIndexed();
  geometry.translate(x, 0, 0);
  return geometry;
}

test('STL-Topologiediagnose meldet das Volumen eines 20-mm-Würfels in mm³', () => {
  const geometry = createWorldUnitCube();
  try {
    const result = stl.analyzeSTLGeometry(geometry);
    assert.equal(result.analyzed, true);
    assert.equal(result.triangleCount, 12);
    assert.equal(result.isClosedEdgeManifold, true);
    assert.equal(result.boundaryEdgeCount, 0);
    assert.equal(result.nonManifoldEdgeCount, 0);
    assert.equal(result.componentCount, 1);
    assert.equal(result.invertedWinding, false);
    assert.ok(Math.abs(result.signedVolumeMM3 - 8000) < 1e-7,
      '20-mm-Würfel muss 8000 mm³ statt eines Weltkoordinaten-Volumens liefern');
    assert.ok(Math.abs(result.weldToleranceMM - 0.0001) < 1e-12);
  } finally {
    geometry.dispose();
  }
});

test('STL-Topologiediagnose erkennt umgekehrte Dreiecksorientierung', () => {
  const geometry = createWorldUnitCube();
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 3) {
    const b = [position.getX(i + 1), position.getY(i + 1), position.getZ(i + 1)];
    const c = [position.getX(i + 2), position.getY(i + 2), position.getZ(i + 2)];
    position.setXYZ(i + 1, ...c);
    position.setXYZ(i + 2, ...b);
  }
  try {
    const result = stl.analyzeSTLGeometry(geometry);
    assert.equal(result.isClosedEdgeManifold, true);
    assert.equal(result.invertedWinding, true);
    assert.ok(Math.abs(result.signedVolumeMM3 + 8000) < 1e-7);
  } finally {
    geometry.dispose();
  }
});

test('STL-Topologiediagnose erkennt offene Dreiecksnetze', () => {
  const geometry = new THREE.PlaneGeometry(2, 2).toNonIndexed();
  try {
    const result = stl.analyzeSTLGeometry(geometry);
    assert.equal(result.isClosedEdgeManifold, false);
    assert.equal(result.boundaryEdgeCount, 4);
    assert.equal(result.invertedWinding, null);
  } finally {
    geometry.dispose();
  }
});

test('STL-Topologiediagnose überspringt Netze oberhalb des Diagnose-Limits', () => {
  const geometry = new THREE.BufferGeometry();
  const triangleCount = 100001;
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(triangleCount * 9), 3));
  try {
    const result = stl.analyzeSTLGeometry(geometry);
    assert.deepEqual(result, {
      analyzed: false,
      reason: 'limit',
      triangleCount,
      maxTriangles: 100000
    });
  } finally {
    geometry.dispose();
  }
});
