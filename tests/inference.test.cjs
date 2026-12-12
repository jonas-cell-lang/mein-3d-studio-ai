const test = require('node:test');
const assert = require('node:assert/strict');
const { findNearestPoint } = require('../src/inference.js');

test('finds the nearest projected point inside the pixel tolerance', () => {
  const candidates = [
    { id: 'far', screenX: 40, screenY: 40 },
    { id: 'near', screenX: 11, screenY: 8 },
    { id: 'middle', screenX: 15, screenY: 8 }
  ];
  assert.equal(findNearestPoint(candidates, { x: 10, y: 8 }, 12).id, 'near');
});

test('returns null when every point is outside the pixel tolerance', () => {
  assert.equal(findNearestPoint([{ screenX: 30, screenY: 30 }], { x: 0, y: 0 }, 12), null);
});

test('keeps the first candidate for an exact distance tie', () => {
  const result = findNearestPoint([
    { id: 'first', screenX: 9, screenY: 10 },
    { id: 'second', screenX: 11, screenY: 10 }
  ], { x: 10, y: 10 }, 4);
  assert.equal(result.id, 'first');
  assert.equal(result.distancePx, 1);
});

test('rejects invalid pointers and malformed candidates safely', () => {
  assert.equal(findNearestPoint([{ screenX: 1, screenY: 1 }], { x: NaN, y: 1 }, 10), null);
  assert.equal(findNearestPoint([null, { screenX: Infinity, screenY: 0 }], { x: 0, y: 0 }, 10), null);
});

test('skips candidates rejected by the visibility predicate', () => {
  const result = findNearestPoint([
    { id: 'hidden', screenX: 10, screenY: 10 },
    { id: 'visible', screenX: 12, screenY: 10 }
  ], { x: 10, y: 10 }, 12, candidate => candidate.id === 'visible');
  assert.equal(result.id, 'visible');
});

test('runs expensive candidate predicates only when a point can improve the current nearest hit', () => {
  const candidates = [
    { id: 'outside', screenX: 100, screenY: 100 },
    { id: 'hidden-nearest', screenX: 1, screenY: 0 },
    { id: 'visible-next', screenX: 2, screenY: 0 },
    { id: 'farther-visible', screenX: 3, screenY: 0 }
  ];
  const checked = [];
  const result = findNearestPoint(candidates, { x: 0, y: 0 }, 12, candidate => {
    checked.push(candidate.id);
    return candidate.id !== 'hidden-nearest';
  });
  assert.equal(result.id, 'visible-next');
  assert.deepEqual(checked, ['hidden-nearest', 'visible-next']);
});



test('prefers a more precise snap kind when candidates are effectively tied', () => {
  const { chooseBestSnapCandidate } = require('../src/inference.js');
  const candidates = [
    { id: 'edge', kind: 'edge', screenX: 10, screenY: 10, distancePx: 2.1 },
    { id: 'midpoint', kind: 'midpoint', screenX: 10, screenY: 10, distancePx: 2.0 },
    { id: 'intersection', kind: 'intersection', screenX: 10, screenY: 10, distancePx: 2.05 },
    { id: 'vertex', kind: 'vertex', screenX: 10, screenY: 10, distancePx: 2.2 }
  ];
  assert.equal(chooseBestSnapCandidate(candidates).id, 'vertex');
});

test('snap priority is independent of input ordering within the tie band', () => {
  const { chooseBestSnapCandidate } = require('../src/inference.js');
  const candidates = [
    { id: 'edge-near', kind: 'edge', screenX: 10, screenY: 10, distancePx: 1 },
    { id: 'vertex-mid', kind: 'vertex', screenX: 10, screenY: 10, distancePx: 1.3 },
    { id: 'edge-far', kind: 'edge', screenX: 10, screenY: 10, distancePx: 1.6 }
  ];
  assert.equal(chooseBestSnapCandidate(candidates).id, 'vertex-mid');
  assert.equal(chooseBestSnapCandidate([...candidates].reverse()).id, 'vertex-mid');
});

test('chooses the genuinely closer snap when the distance gap exceeds the tie tolerance', () => {
  const { chooseBestSnapCandidate } = require('../src/inference.js');
  const result = chooseBestSnapCandidate([
    { id: 'vertex', kind: 'vertex', screenX: 10, screenY: 10, distancePx: 2 },
    { id: 'edge', kind: 'edge', screenX: 10, screenY: 10, distancePx: 1.5 }
  ]);
  assert.equal(result.id, 'edge');
});

test('keeps the first candidate when distance and snap priority are equal', () => {
  const { chooseBestSnapCandidate } = require('../src/inference.js');
  const result = chooseBestSnapCandidate([
    { id: 'first', kind: 'midpoint', screenX: 10, screenY: 10, distancePx: 2 },
    { id: 'second', kind: 'midpoint', screenX: 10, screenY: 10, distancePx: 2.1 }
  ]);
  assert.equal(result.id, 'first');
});

test('ignores malformed snap candidates and invalid tolerances', () => {
  const { chooseBestSnapCandidate } = require('../src/inference.js');
  assert.equal(chooseBestSnapCandidate([null, { kind: 'vertex', distancePx: NaN, screenX: 0, screenY: 0 }]), null);
  assert.equal(chooseBestSnapCandidate([{ kind: 'vertex', distancePx: 1, screenX: 0, screenY: 0 }], -1), null);
});

test('finds feature edges but ignores the diagonal inside a flat triangulated quad', () => {
  const positions = [
    0,0,0, 1,0,0, 1,1,0,
    0,0,0, 1,1,0, 0,1,0
  ];
  const edges = require('../src/inference.js').findFeatureEdgeMidpoints(positions);
  assert.equal(edges.length, 4);
  assert.ok(edges.every(edge => edge.boundary));
  assert.equal(edges.some(edge => edge.start[0] === 0 && edge.start[1] === 0 && edge.end[0] === 1 && edge.end[1] === 1), false);
});

test('detects a sharp crease after welding duplicated triangle vertices', () => {
  const positions = [
    0,0,0, 1,0,0, 0,1,0,
    0,0,0, 0,0,1, 1,0,0
  ];
  const edges = require('../src/inference.js').findFeatureEdgeMidpoints(positions);
  const shared = edges.find(edge =>
    edge.midpoint[0] === 0.5 && edge.midpoint[1] === 0 && edge.midpoint[2] === 0);
  assert.ok(shared, 'gemeinsame scharfe Kante fehlt');
  assert.equal(shared.boundary, false);
});

test('returns no feature edges for malformed or degenerate geometry', () => {
  assert.deepEqual(require('../src/inference.js').findFeatureEdgeMidpoints([0,0,0, 1,0,0]), []);
  assert.deepEqual(require('../src/inference.js').findFeatureEdgeMidpoints([0,0,0, 1,0,0, 2,0,0]), []);
});


test('projects the pointer onto the nearest visible segment and interpolates its world position', () => {
  const { findNearestPointOnSegments } = require('../src/inference.js');
  const result = findNearestPointOnSegments([
    { id: 'edge', start: { screenX: 0, screenY: 0, world: [0, 0, 0] }, end: { screenX: 100, screenY: 0, world: [10, 0, 0] } }
  ], { x: 35, y: 4 }, 12);
  assert.equal(result.id, 'edge');
  assert.equal(result.t, 0.35);
  assert.deepEqual(result.world, [3.5, 0, 0]);
  assert.equal(result.distancePx, 4);
});

test('clamps segment projection to its endpoints and respects pixel tolerance', () => {
  const { findNearestPointOnSegments } = require('../src/inference.js');
  const segment = { start: { screenX: 10, screenY: 10 }, end: { screenX: 20, screenY: 10 } };
  assert.equal(findNearestPointOnSegments([segment], { x: 2, y: 10 }, 7), null);
  const result = findNearestPointOnSegments([segment], { x: 2, y: 10 }, 8.1);
  assert.equal(result.t, 0);
  assert.equal(result.screenX, 10);
});

test('ignores malformed, zero-length and rejected segments', () => {
  const { findNearestPointOnSegments } = require('../src/inference.js');
  const result = findNearestPointOnSegments([
    null,
    { start: { screenX: 1, screenY: 1 }, end: { screenX: 1, screenY: 1 } },
    { id: 'hidden', start: { screenX: 0, screenY: 0 }, end: { screenX: 10, screenY: 0 } }
  ], { x: 5, y: 1 }, 12, segment => segment.id !== 'hidden');
  assert.equal(result, null);
});


test('uses perspective-correct interpolation for projected 3D edges', () => {
  const { findNearestPointOnSegments } = require('../src/inference.js');
  const result = findNearestPointOnSegments([{
    start: { screenX: 0, screenY: 0, world: [0, 0, 0], cameraDepth: 10 },
    end: { screenX: 100, screenY: 0, world: [3, 0, 0], cameraDepth: 20 }
  }], { x: 50, y: 0 }, 1);
  assert.equal(result.t, 0.5);
  assert.ok(Math.abs(result.worldT - 1 / 3) < 1e-12);
  assert.ok(Math.abs(result.world[0] - 1) < 1e-12);
});

test('finds an interior crossing and averages matching world positions', () => {
  const { findSegmentIntersections } = require('../src/inference.js');
  const intersections = findSegmentIntersections([
    { start: { screenX: 0, screenY: 5, world: [0, 5, 0] }, end: { screenX: 10, screenY: 5, world: [10, 5, 0] } },
    { start: { screenX: 5, screenY: 0, world: [5, 0, 0] }, end: { screenX: 5, screenY: 10, world: [5, 10, 0] } }
  ]);
  assert.equal(intersections.length, 1);
  assert.deepEqual(intersections[0].world, [5, 5, 0]);
  assert.equal(intersections[0].screenX, 5);
  assert.equal(intersections[0].screenY, 5);
});

test('ignores parallel, collinear and endpoint-only segment contacts', () => {
  const { findSegmentIntersections } = require('../src/inference.js');
  const parallel = [
    { start: { screenX: 0, screenY: 0, world: [0,0,0] }, end: { screenX: 10, screenY: 0, world: [10,0,0] } },
    { start: { screenX: 0, screenY: 2, world: [0,2,0] }, end: { screenX: 10, screenY: 2, world: [10,2,0] } }
  ];
  const endpoint = [
    { start: { screenX: 0, screenY: 0, world: [0,0,0] }, end: { screenX: 5, screenY: 5, world: [5,5,0] } },
    { start: { screenX: 5, screenY: 5, world: [5,5,0] }, end: { screenX: 10, screenY: 0, world: [10,0,0] } }
  ];
  assert.deepEqual(findSegmentIntersections(parallel), []);
  assert.deepEqual(findSegmentIntersections(endpoint), []);
});

test('rejects screen crossings whose projected world positions disagree', () => {
  const { findSegmentIntersections } = require('../src/inference.js');
  const intersections = findSegmentIntersections([
    { start: { screenX: 0, screenY: 5, world: [0,5,0] }, end: { screenX: 10, screenY: 5, world: [10,5,0] } },
    { start: { screenX: 5, screenY: 0, world: [5,0,5] }, end: { screenX: 5, screenY: 10, world: [5,10,5] } }
  ]);
  assert.deepEqual(intersections, []);
});

test('uses perspective-correct interpolation for crossing world positions', () => {
  const { findSegmentIntersections } = require('../src/inference.js');
  const intersections = findSegmentIntersections([
    { start: { screenX: 0, screenY: 5, world: [0,1,0], cameraDepth: 10 }, end: { screenX: 10, screenY: 5, world: [3,1,0], cameraDepth: 20 } },
    { start: { screenX: 5, screenY: 0, world: [1,0,0], cameraDepth: 10 }, end: { screenX: 5, screenY: 10, world: [1,3,0], cameraDepth: 20 } }
  ]);
  assert.equal(intersections.length, 1);
  assert.ok(Math.abs(intersections[0].world[0] - 1) < 1e-12);
  assert.ok(Math.abs(intersections[0].world[1] - 1) < 1e-12);
});


test('constrains a point to the dominant axis of an arbitrary sketch plane', () => {
  const { constrainPointToPlaneAxis } = require('../src/inference.js');
  assert.deepEqual(
    constrainPointToPlaneAxis([1, 2, 3], [4, 7, 3], [1, 0, 0], [0, 1, 0]),
    [1, 7, 3]
  );
  assert.deepEqual(
    constrainPointToPlaneAxis([1, 2, 3], [4, 7, 3], [1, 0, 0], [0, 0, 1]),
    [4, 2, 3]
  );
  assert.deepEqual(
    constrainPointToPlaneAxis([0, 0, 0], [1, 5, 0], [0, 1, 0], [0, 0, 1]),
    [0, 5, 0]
  );
});

test('infers near-axis sketch movement on XY, XZ and YZ planes', () => {
  const { inferPointToPlaneAxis } = require('../src/inference.js');
  const xy = inferPointToPlaneAxis([0, 0, 0], [10, 0.2, 0], [1, 0, 0], [0, 1, 0]);
  assert.equal(xy.axis, 'u');
  assert.ok(Math.abs(xy.angleDegrees - Math.atan2(0.2, 10) * 180 / Math.PI) < 1e-10);
  assert.deepEqual(xy.point, [10, 0, 0]);

  const xz = inferPointToPlaneAxis([1, 2, 3], [5, 2, 3.1], [1, 0, 0], [0, 0, 1]);
  assert.equal(xz.axis, 'u');
  assert.deepEqual(xz.point, [5, 2, 3]);

  const yz = inferPointToPlaneAxis([1, 2, 3], [1, 7, 3.1], [0, 1, 0], [0, 0, 1]);
  assert.equal(yz.axis, 'u');
  assert.deepEqual(yz.point, [1, 7, 3]);
});

test('does not infer movement outside the angular tolerance or for zero movement', () => {
  const { inferPointToPlaneAxis } = require('../src/inference.js');
  assert.equal(inferPointToPlaneAxis([0, 0, 0], [10, 1, 0], [1, 0, 0], [0, 1, 0]), null);
  assert.equal(inferPointToPlaneAxis([0, 0, 0], [0, 0, 0], [1, 0, 0], [0, 1, 0]), null);
});

test('rejects malformed axes and invalid angular tolerances', () => {
  const { inferPointToPlaneAxis } = require('../src/inference.js');
  assert.equal(inferPointToPlaneAxis([0,0,0], [1,0,0], [0,0,0], [0,1,0]), null);
  assert.equal(inferPointToPlaneAxis([0,0,0], [1,0,0], [1,0,0], [0,1,0], 90), null);
  assert.equal(inferPointToPlaneAxis([0,0,0], [1,0,0], [1,0,0], [0,1,0], NaN), null);
});

test('rejects invalid axes and preserves the start point when movement is zero', () => {
  const { constrainPointToPlaneAxis } = require('../src/inference.js');
  assert.equal(constrainPointToPlaneAxis([0,0,0], [1,1,1], [0,0,0], [0,1,0]), null);
  assert.equal(constrainPointToPlaneAxis([0,0,0], [1,1,1], [1,0,0], [0,1]), null);
  assert.deepEqual(constrainPointToPlaneAxis([2,3,4], [2,3,4], [1,0,0], [0,1,0]), [2,3,4]);
});


test('infers parallel and perpendicular sketch directions from reference segments', () => {
  const { inferPointToSegmentDirection } = require('../src/inference.js');
  const reference = [{ start: [0, 0, 0], end: [0, 10, 0] }];
  const parallel = inferPointToSegmentDirection([2, 3, 0], [2.1, 13, 0], reference,
    [1, 0, 0], [0, 1, 0], 3);
  assert.equal(parallel.relation, 'parallel');
  assert.equal(parallel.segmentIndex, 0);
  assert.ok(Math.abs(parallel.point[0] - 2) < 1e-10);
  assert.ok(Math.abs(parallel.point[1] - 13) < 1e-8);

  const perpendicular = inferPointToSegmentDirection([2, 3, 0], [12.1, 3.1, 0], reference,
    [1, 0, 0], [0, 1, 0], 3);
  assert.equal(perpendicular.relation, 'perpendicular');
  assert.equal(perpendicular.segmentIndex, 0);
  assert.ok(Math.abs(perpendicular.point[0] - 12.1) < 1e-8);
  assert.ok(Math.abs(perpendicular.point[1] - 3) < 1e-8);
});

test('infers parallel and perpendicular reference directions on XY, XZ and YZ planes', () => {
  const { inferPointToSegmentDirection } = require('../src/inference.js');
  const cases = [
    {
      name: 'XY', start: [1, 2, 3],
      parallelEnd: [11, 2.1, 3], perpendicularEnd: [1.1, 12, 3],
      reference: { start: [0, 0, 3], end: [10, 0, 3] },
      u: [1, 0, 0], v: [0, 1, 0],
      expectedParallel: [11, 2, 3], expectedPerpendicular: [1, 12, 3]
    },
    {
      name: 'XZ', start: [1, 2, 3],
      parallelEnd: [11, 2, 3.1], perpendicularEnd: [1.1, 2, 13],
      reference: { start: [0, 2, 0], end: [10, 2, 0] },
      u: [1, 0, 0], v: [0, 0, 1],
      expectedParallel: [11, 2, 3], expectedPerpendicular: [1, 2, 13]
    },
    {
      name: 'YZ', start: [1, 2, 3],
      parallelEnd: [1, 12, 3.1], perpendicularEnd: [1, 2.1, 13],
      reference: { start: [1, 0, 0], end: [1, 10, 0] },
      u: [0, 1, 0], v: [0, 0, 1],
      expectedParallel: [1, 12, 3], expectedPerpendicular: [1, 2, 13]
    }
  ];
  for (const item of cases) {
    const parallel = inferPointToSegmentDirection(item.start, item.parallelEnd,
      [item.reference], item.u, item.v, 3);
    assert.equal(parallel?.relation, 'parallel', item.name + ': Parallelfall nicht erkannt');
    parallel.point.forEach((value, index) =>
      assert.ok(Math.abs(value - item.expectedParallel[index]) < 1e-7,
        item.name + ': falscher Parallelpunkt ' + JSON.stringify(parallel)));

    const perpendicular = inferPointToSegmentDirection(item.start, item.perpendicularEnd,
      [item.reference], item.u, item.v, 3);
    assert.equal(perpendicular?.relation, 'perpendicular',
      item.name + ': Senkrechtfall nicht erkannt');
    perpendicular.point.forEach((value, index) =>
      assert.ok(Math.abs(value - item.expectedPerpendicular[index]) < 1e-7,
        item.name + ': falscher Senkrechtpunkt ' + JSON.stringify(perpendicular)));
  }
});

test('prefers the nearest reference edge when inferred angles are effectively tied', () => {
  const { inferPointToSegmentDirection } = require('../src/inference.js');
  const radians = degrees => degrees * Math.PI / 180;
  const segments = [
    { start: [0, 0, 0], end: [10, Math.tan(radians(0.05)) * 10, 0], distancePx: 30 },
    { start: [0, 0, 0], end: [10, Math.tan(radians(0.1)) * 10, 0], distancePx: 10 }
  ];
  const inferred = inferPointToSegmentDirection([0, 0, 0], [10, 0, 0],
    segments, [1, 0, 0], [0, 1, 0], 3);
  assert.equal(inferred.relation, 'parallel');
  assert.equal(inferred.segmentIndex, 1);
  assert.equal(inferred.distancePx, 10);
});

test('selects the nearest effectively tied reference edge regardless of candidate order', () => {
  const { inferPointToSegmentDirection } = require('../src/inference.js');
  const radians = degrees => degrees * Math.PI / 180;
  const farther = {
    start: [0, 0, 0], end: [10, Math.tan(radians(0.05)) * 10, 0], distancePx: 30
  };
  const nearer = {
    start: [0, 0, 0], end: [10, Math.tan(radians(0.1)) * 10, 0], distancePx: 10
  };
  for (const candidates of [[farther, nearer], [nearer, farther]]) {
    const inferred = inferPointToSegmentDirection([0, 0, 0], [10, 0, 0],
      candidates, [1, 0, 0], [0, 1, 0], 3);
    assert.equal(inferred?.distancePx, 10);
    assert.equal(inferred?.segmentIndex, candidates.indexOf(nearer));
  }
});

test('prefers a clearly better angular match over a closer but misaligned reference edge', () => {
  const { inferPointToSegmentDirection } = require('../src/inference.js');
  const radians = degrees => degrees * Math.PI / 180;
  const segments = [
    { start: [0, 0, 0], end: [10, Math.tan(radians(2.5)) * 10, 0], distancePx: 2 },
    { start: [0, 0, 0], end: [10, Math.tan(radians(0.5)) * 10, 0], distancePx: 40 }
  ];
  const inferred = inferPointToSegmentDirection([0, 0, 0], [10, 0, 0],
    segments, [1, 0, 0], [0, 1, 0], 3);
  assert.equal(inferred?.segmentIndex, 1);
  assert.equal(inferred?.distancePx, 40);
  assert.ok(inferred?.angleDegrees < 0.6);
});

test('does not infer a reference direction outside tolerance or from degenerate segments', () => {
  const { inferPointToSegmentDirection } = require('../src/inference.js');
  assert.equal(inferPointToSegmentDirection([0,0,0], [10,4,0],
    [{ start: [0,0,0], end: [0,10,0] }], [1,0,0], [0,1,0], 3), null);
  assert.equal(inferPointToSegmentDirection([0,0,0], [10,0,0],
    [{ start: [1,1,1], end: [1,1,1] }], [1,0,0], [0,1,0]), null);
  assert.equal(inferPointToSegmentDirection([0,0,0], [0,0,0],
    [{ start: [0,0,0], end: [0,10,0] }], [1,0,0], [0,1,0]), null);
});

test('rejects malformed reference segments, axes and angular tolerances', () => {
  const { inferPointToSegmentDirection } = require('../src/inference.js');
  assert.equal(inferPointToSegmentDirection([0,0,0], [1,0,0], null,
    [1,0,0], [0,1,0]), null);
  assert.equal(inferPointToSegmentDirection([0,0,0], [1,0,0],
    [{ start: [0,0], end: [1,0,0] }], [1,0,0], [0,1,0]), null);
  assert.equal(inferPointToSegmentDirection([0,0,0], [1,0,0],
    [{ start: [0,0,0], end: [0,1,0] }], [0,0,0], [0,1,0]), null);
  assert.equal(inferPointToSegmentDirection([0,0,0], [1,0,0],
    [{ start: [0,0,0], end: [0,1,0] }], [1,0,0], [0,1,0], 90), null);
});

test('creates a right-handed orthonormal plane frame for an arbitrary face normal', () => {
  const { createPlaneFrame } = require('../src/inference.js');
  const frame = createPlaneFrame([4, -2, 7], [1, 2, 3]);
  assert.ok(frame);
  const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
  for (const axis of [frame.u, frame.v, frame.normal]) {
    assert.ok(Math.abs(Math.hypot(...axis) - 1) < 1e-10);
  }
  assert.ok(Math.abs(dot(frame.u, frame.v)) < 1e-10);
  assert.ok(Math.abs(dot(frame.u, frame.normal)) < 1e-10);
  assert.ok(Math.abs(dot(frame.v, frame.normal)) < 1e-10);
  const cross = [
    frame.u[1] * frame.v[2] - frame.u[2] * frame.v[1],
    frame.u[2] * frame.v[0] - frame.u[0] * frame.v[2],
    frame.u[0] * frame.v[1] - frame.u[1] * frame.v[0]
  ];
  assert.ok(dot(cross, frame.normal) > 1 - 1e-10);
});

test('projects and reconstructs points on tilted face planes without losing normal offset', () => {
  const { createPlaneFrame, projectPointToPlane, liftPlanePoint } = require('../src/inference.js');
  const frame = createPlaneFrame([12, -5, 3], [2, -1, 4], [1, 1, 0]);
  const original = [19.25, 8.5, -2.75];
  const projected = projectPointToPlane(original, frame);
  assert.ok(projected);
  const reconstructed = liftPlanePoint(projected.uv, frame, projected.distance);
  reconstructed.forEach((value, index) =>
    assert.ok(Math.abs(value - original[index]) < 1e-9));
  const onPlane = liftPlanePoint(projected.uv, frame);
  assert.ok(Math.abs(projectPointToPlane(onPlane, frame).distance) < 1e-9);
});

test('rejects degenerate plane frames and malformed projection inputs', () => {
  const { createPlaneFrame, projectPointToPlane, liftPlanePoint } = require('../src/inference.js');
  assert.equal(createPlaneFrame([0, 0, 0], [0, 0, 0]), null);
  assert.equal(createPlaneFrame([0, 0, 0], [0, 0, 1], [0, 0, 2]), null);
  assert.equal(createPlaneFrame([0, 0, 0], [0, 0, 1], [NaN, 0, 0]), null);
  const frame = createPlaneFrame([0, 0, 0], [0, 0, 1]);
  assert.equal(projectPointToPlane([1, 2], frame), null);
  assert.equal(projectPointToPlane([1, 2, 3], null), null);
  assert.equal(liftPlanePoint([1], frame), null);
  assert.equal(liftPlanePoint([1, 2], frame, Infinity), null);
});

