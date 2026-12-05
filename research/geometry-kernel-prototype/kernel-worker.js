import { OcctKernel } from "occt-wasm";

self.addEventListener("message", async (event) => {
  if (event.data?.type !== "run") return;
  let kernel;
  try {
    kernel = await OcctKernel.init({ wasm: "/occt-wasm.wasm" });
    const box = kernel.makeBox(10, 20, 30);
    const volume = kernel.getVolume(box);
    const mesh = kernel.tessellate(box);
    let drilledPlate = kernel.makeBox(40, 30, 5);
    const cutCylinder = (source, x, y, radius, height) => {
      const rawCylinder = kernel.makeCylinder(radius, height);
      let cutter = null;
      try {
        cutter = kernel.translate(rawCylinder, x, y, -0.1);
        return kernel.cut(source, cutter);
      } finally {
        if (cutter) kernel.release(cutter);
        kernel.release(rawCylinder);
      }
    };
    for (const [x, y] of [
      [6, 7], [14, 7], [22, 7], [30, 7],
      [6, 15], [14, 15], [22, 15], [30, 15],
      [6, 23], [14, 23], [22, 23], [30, 23]
    ]) {
      const next = cutCylinder(drilledPlate, x, y, 1, 5.2);
      kernel.release(drilledPlate);
      drilledPlate = next;
    }
    const drilledVolume = kernel.getVolume(drilledPlate);
    const expectedDrilledVolume = 6000 - 60 * Math.PI;
    if (Math.abs(drilledVolume - expectedDrilledVolume) > 1e-6) {
      throw new Error(`Worker boolean volume mismatch: expected ${expectedDrilledVolume}, got ${drilledVolume}`);
    }
    const drilledSolidCount = kernel.getShapeType(drilledPlate) === "solid"
      ? 1
      : kernel.subShapeCount(drilledPlate, "solid");
    if (drilledSolidCount !== 1) {
      throw new Error(`Worker expected one solid after 12 holes, got ${drilledSolidCount}`);
    }
    const drilledMesh = kernel.tessellate(drilledPlate);
    if (!drilledMesh.triangleCount || !drilledMesh.positions.length || !drilledMesh.indices.length) {
      throw new Error("Worker failed to tessellate the 12-hole plate");
    }

    // Larger browser-worker stress case: forty through-holes in one plate.
    const patternedHoleCount = 40;
    let patternedResult = kernel.makeBox(80, 50, 4);
    for (let row = 0; row < 5; row++) {
      for (let column = 0; column < 8; column++) {
        const x = 8 + column * 9;
        const y = 7 + row * 9;
        const next = cutCylinder(patternedResult, x, y, 1.5, 4.2);
        kernel.release(patternedResult);
        patternedResult = next;
      }
    }
    const patternedVolume = kernel.getVolume(patternedResult);
    const expectedPatternedVolume = 80 * 50 * 4 - patternedHoleCount * Math.PI * 1.5 ** 2 * 4;
    if (Math.abs(patternedVolume - expectedPatternedVolume) > 1e-6) {
      throw new Error(`Worker 40-hole volume mismatch: expected ${expectedPatternedVolume}, got ${patternedVolume}`);
    }
    const patternedSolidCount = kernel.getShapeType(patternedResult) === "solid"
      ? 1
      : kernel.subShapeCount(patternedResult, "solid");
    if (patternedSolidCount !== 1) {
      throw new Error(`Worker expected one solid after 40 holes, got ${patternedSolidCount}`);
    }
    const patternedMesh = kernel.tessellate(patternedResult);
    if (!patternedMesh.triangleCount || !patternedMesh.positions.length || !patternedMesh.indices.length) {
      throw new Error("Worker failed to tessellate the 40-hole plate");
    }

    // Thin-wall boolean: a 0.5 mm radius hole through a 1.2 mm plate.
    const thinPlate = kernel.makeBox(40, 30, 1.2);
    const thinResult = cutCylinder(thinPlate, 20, 15, 0.5, 1.4);
    kernel.release(thinPlate);
    const thinVolume = kernel.getVolume(thinResult);
    const expectedThinVolume = 40 * 30 * 1.2 - Math.PI * 0.5 ** 2 * 1.2;
    if (Math.abs(thinVolume - expectedThinVolume) > 1e-6) {
      throw new Error(`Worker thin-wall volume mismatch: expected ${expectedThinVolume}, got ${thinVolume}`);
    }
    const thinSolidCount = kernel.getShapeType(thinResult) === "solid"
      ? 1
      : kernel.subShapeCount(thinResult, "solid");
    if (thinSolidCount !== 1) {
      throw new Error(`Worker expected one thin-plate solid, got ${thinSolidCount}`);
    }
    const thinMesh = kernel.tessellate(thinResult);
    if (!thinMesh.triangleCount || !thinMesh.positions.length || !thinMesh.indices.length) {
      throw new Error("Worker failed to tessellate the thin plate");
    }

    // Push/Pull kernel smoke: extrude one planar box face outward and inward.
    const pushPullBase = kernel.makeBox(10, 20, 30);
    const pushPullFaces = kernel.getSubShapes(pushPullBase, "face");
    let pushPullOutward = null;
    let pushPullInward = null;
    let pushPullFaceAreaMM2 = 0;
    try {
      const faceAreas = pushPullFaces.map((face, index) => ({
        face, index, area: kernel.getSurfaceArea(face)
      }));
      const targetFace = faceAreas.reduce((best, entry) => entry.area > best.area ? entry : best);
      pushPullFaceAreaMM2 = targetFace.area;
      const faceMesh = kernel.tessellate(targetFace.face);
      const normal = [0, 0, 0];
      for (let i = 0; i < faceMesh.indices.length; i += 3) {
        const ids = [faceMesh.indices[i], faceMesh.indices[i + 1], faceMesh.indices[i + 2]];
        const point = id => [faceMesh.positions[id * 3], faceMesh.positions[id * 3 + 1], faceMesh.positions[id * 3 + 2]];
        const a = point(ids[0]), b = point(ids[1]), c = point(ids[2]);
        const ab = [b[0]-a[0], b[1]-a[1], b[2]-a[2]];
        const ac = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
        normal[0] += ab[1]*ac[2] - ab[2]*ac[1];
        normal[1] += ab[2]*ac[0] - ab[0]*ac[2];
        normal[2] += ab[0]*ac[1] - ab[1]*ac[0];
      }
      const normalLength = Math.hypot(...normal);
      if (!Number.isFinite(normalLength) || normalLength < 1e-9) throw new Error("Push/Pull face normal was degenerate");
      for (let i = 0; i < 3; i++) normal[i] /= normalLength;
      const outwardPrism = kernel.extrude(targetFace.face, normal[0]*5, normal[1]*5, normal[2]*5);
      pushPullOutward = kernel.fuse(pushPullBase, outwardPrism);
      kernel.release(outwardPrism);
      const inwardPrism = kernel.extrude(targetFace.face, -normal[0]*5, -normal[1]*5, -normal[2]*5);
      pushPullInward = kernel.cut(pushPullBase, inwardPrism);
      kernel.release(inwardPrism);
      const outwardVolume = kernel.getVolume(pushPullOutward);
      const inwardVolume = kernel.getVolume(pushPullInward);
      const expectedOutwardVolume = 6000 + targetFace.area * 5;
      const expectedInwardVolume = 6000 - targetFace.area * 5;
      const outwardSolidCount = kernel.getShapeType(pushPullOutward) === "solid" ? 1 : kernel.subShapeCount(pushPullOutward, "solid");
      const inwardSolidCount = kernel.getShapeType(pushPullInward) === "solid" ? 1 : kernel.subShapeCount(pushPullInward, "solid");
      if (!kernel.isValid(pushPullOutward) || !kernel.isValid(pushPullInward) ||
          outwardSolidCount !== 1 || inwardSolidCount !== 1 ||
          Math.abs(outwardVolume - expectedOutwardVolume) > 1e-6 ||
          Math.abs(inwardVolume - expectedInwardVolume) > 1e-6) {
        throw new Error("Push/Pull did not preserve a valid single solid or expected analytic volume");
      }
    } finally {
      if (pushPullOutward) kernel.release(pushPullOutward);
      if (pushPullInward) kernel.release(pushPullInward);
      pushPullFaces.forEach(face => kernel.release(face));
      kernel.release(pushPullBase);
    }

    // Sequential Push/Pull: edit the same B-Rep twice after re-reading its topology.
    // Start with a 20 mm cube, extend +X by 5 mm, then extend the opposite -X face by 3 mm.
    let sequentialShape = kernel.makeBox(20, 20, 20);
    const sequentialSteps = [];
    const performSequentialPushPull = (source, axis, extreme, distanceMM) => {
      const bounds = kernel.getBoundingBox(source, { precise: true, useTriangulation: false });
      const minKey = ["xmin", "ymin", "zmin"][axis];
      const maxKey = ["xmax", "ymax", "zmax"][axis];
      const targetCoordinate = extreme === "max" ? bounds[maxKey] : bounds[minKey];
      const solidCenter = [
        (bounds.xmin + bounds.xmax) / 2,
        (bounds.ymin + bounds.ymax) / 2,
        (bounds.zmin + bounds.zmax) / 2
      ];
      const faces = kernel.getSubShapes(source, "face");
      let translated = null;
      let prism = null;
      let resultShape = null;
      try {
        const candidates = faces.filter(face => kernel.surfaceType(face) === "plane").map(face => {
          const mesh = kernel.tessellate(face);
          const center = [0, 0, 0];
          const count = mesh.positions.length / 3;
          for (let index = 0; index < count; index++) {
            for (let component = 0; component < 3; component++) {
              center[component] += mesh.positions[index * 3 + component] / count;
            }
          }
          return { face, mesh, center, delta: Math.abs(center[axis] - targetCoordinate) };
        });
        if (!candidates.length) throw new Error("Sequential Push/Pull could not find a planar face.");
        candidates.sort((a, b) => a.delta - b.delta);
        const target = candidates[0];
        if (target.delta > 1e-5) throw new Error("Sequential Push/Pull could not resolve the requested outer face.");
        const normal = [0, 0, 0];
        for (let index = 0; index < target.mesh.indices.length; index += 3) {
          const ids = [target.mesh.indices[index], target.mesh.indices[index + 1], target.mesh.indices[index + 2]];
          const point = id => [
            target.mesh.positions[id * 3],
            target.mesh.positions[id * 3 + 1],
            target.mesh.positions[id * 3 + 2]
          ];
          const a = point(ids[0]), b = point(ids[1]), c = point(ids[2]);
          const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          normal[0] += ab[1] * ac[2] - ab[2] * ac[1];
          normal[1] += ab[2] * ac[0] - ab[0] * ac[2];
          normal[2] += ab[0] * ac[1] - ab[1] * ac[0];
        }
        const normalLength = Math.hypot(...normal);
        if (!Number.isFinite(normalLength) || normalLength < 1e-9) {
          throw new Error("Sequential Push/Pull found a degenerate face normal.");
        }
        for (let component = 0; component < 3; component++) normal[component] /= normalLength;
        const outwardDot = normal.reduce((sum, value, component) =>
          sum + value * (target.center[component] - solidCenter[component]), 0);
        if (Math.abs(outwardDot) < 1e-9) throw new Error("Sequential Push/Pull could not orient the face normal.");
        if (outwardDot < 0) for (let component = 0; component < 3; component++) normal[component] *= -1;
        const overlap = 0.01;
        translated = kernel.translate(target.face,
          normal[0] * -overlap, normal[1] * -overlap, normal[2] * -overlap);
        prism = kernel.extrude(translated,
          normal[0] * (distanceMM + overlap),
          normal[1] * (distanceMM + overlap),
          normal[2] * (distanceMM + overlap));
        resultShape = kernel.fuse(source, prism);
        if (kernel.getShapeType(resultShape) !== "solid") {
          const solids = kernel.getSubShapes(resultShape, "solid");
          if (!Array.isArray(solids) || solids.length !== 1) {
            if (Array.isArray(solids)) solids.forEach(solid => kernel.release(solid));
            throw new Error("Sequential Push/Pull did not return exactly one solid.");
          }
          const compound = resultShape;
          resultShape = solids[0];
          kernel.release(compound);
        }
        const volume = kernel.getVolume(resultShape);
        if (!kernel.isValid(resultShape) || kernel.getShapeType(resultShape) !== "solid" || volume <= 0) {
          throw new Error("Sequential Push/Pull produced an invalid solid.");
        }
        const output = resultShape;
        resultShape = null;
        return { shape: output, volume, normal, faceAreaMM2: kernel.getSurfaceArea(target.face) };
      } finally {
        if (resultShape) kernel.release(resultShape);
        if (prism) kernel.release(prism);
        if (translated) kernel.release(translated);
        faces.forEach(face => kernel.release(face));
      }
    };
    try {
      const firstStep = performSequentialPushPull(sequentialShape, 0, "max", 5);
      kernel.release(sequentialShape);
      sequentialShape = firstStep.shape;
      sequentialSteps.push({ volumeMM3: firstStep.volume, faceAreaMM2: firstStep.faceAreaMM2 });
      const secondStep = performSequentialPushPull(sequentialShape, 0, "min", 3);
      kernel.release(sequentialShape);
      sequentialShape = secondStep.shape;
      sequentialSteps.push({ volumeMM3: secondStep.volume, faceAreaMM2: secondStep.faceAreaMM2 });
      if (Math.abs(sequentialSteps[0].volumeMM3 - 10000) > 1e-6 ||
          Math.abs(sequentialSteps[1].volumeMM3 - 11200) > 1e-6 ||
          sequentialSteps.some(step => Math.abs(step.faceAreaMM2 - 400) > 1e-6)) {
        throw new Error("Sequential Push/Pull volume or refreshed face topology did not match the analytic result.");
      }
    } finally {
      if (sequentialShape) kernel.release(sequentialShape);
    }

    // Explicitly release all tracked shapes and prove the kernel remains reusable.
    kernel.releaseAll();
    const reuseBox = kernel.makeBox(2, 2, 2);
    const reuseVolume = kernel.getVolume(reuseBox);
    if (Math.abs(reuseVolume - 8) > 1e-7) {
      throw new Error(`Worker kernel reuse failed after releaseAll: expected 8, got ${reuseVolume}`);
    }
    kernel.releaseAll();
    self.postMessage({
      status: "passed",
      volume,
      triangleCount: mesh.triangleCount,
      positionValues: mesh.positions.length,
      indexValues: mesh.indices.length,
      booleanStress: {
        holes: 12,
        volume: drilledVolume,
        expectedVolume: expectedDrilledVolume,
        solidCount: drilledSolidCount,
        triangleCount: drilledMesh.triangleCount,
        positionValues: drilledMesh.positions.length,
        indexValues: drilledMesh.indices.length
      },
      patternedStress: {
        holes: patternedHoleCount,
        volume: patternedVolume,
        expectedVolume: expectedPatternedVolume,
        solidCount: patternedSolidCount,
        triangleCount: patternedMesh.triangleCount,
        positionValues: patternedMesh.positions.length,
        indexValues: patternedMesh.indices.length
      },
      thinWallStress: {
        thicknessMM: 1.2,
        radiusMM: 0.5,
        volume: thinVolume,
        expectedVolume: expectedThinVolume,
        solidCount: thinSolidCount,
        triangleCount: thinMesh.triangleCount
      },
      pushPullStress: {
        status: "passed",
        faceAreaMM2: pushPullFaceAreaMM2,
        outwardVolumeMM3: 6000 + pushPullFaceAreaMM2 * 5,
        inwardVolumeMM3: 6000 - pushPullFaceAreaMM2 * 5,
        solidCount: 1
      },
      sequentialPushPullStress: {
        status: "passed",
        steps: sequentialSteps,
        finalVolumeMM3: sequentialSteps[1].volumeMM3
      },
      releaseAndReuse: { status: "passed", boxVolume: reuseVolume }
    });
  } catch (error) {
    self.postMessage({
      status: "failed",
      message: error instanceof Error ? error.message : String(error)
    });
  } finally {
    if (kernel) kernel[Symbol.dispose]();
  }
});
