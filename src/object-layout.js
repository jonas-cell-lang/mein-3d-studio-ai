(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SILMOObjectLayout = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const AXES = new Set(['x', 'y', 'z']);
  const OPERATIONS = new Set(['align', 'distribute', 'gap']);

  function validateBounds(bounds, axis) {
    if (!Array.isArray(bounds) || bounds.length < 2) {
      throw new Error('Mindestens zwei Objektgrenzen werden benötigt.');
    }
    if (!AXES.has(axis)) throw new Error('Ungültige Ausrichtungsachse.');
    return bounds.map((box, index) => {
      const min = Number(box?.min?.[axis]);
      const max = Number(box?.max?.[axis]);
      if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
        throw new Error('Ungültige Objektgrenzen bei Objekt ' + (index + 1) + '.');
      }
      return { min, max, center: (min + max) / 2, width: max - min, index };
    });
  }

  // Übersetzt eine gewünschte Weltverschiebung in die lokalen Koordinaten
  // des Elternobjekts. So bleibt die Ausrichtung auch in transformierten Gruppen korrekt.
  function applyWorldDelta(object, axis, delta, THREE) {
    if (!object || !object.position || !THREE?.Vector3 || !AXES.has(axis) || !Number.isFinite(delta)) {
      throw new Error('Ungültige Objektverschiebung.');
    }
    if (typeof object.updateMatrixWorld === 'function') object.updateMatrixWorld(true);
    const worldOffset = new THREE.Vector3();
    worldOffset[axis] = delta;
    if (object.parent && typeof object.getWorldPosition === 'function' &&
        typeof object.parent.worldToLocal === 'function') {
      object.parent.updateMatrixWorld(true);
      const determinant = object.parent.matrixWorld?.determinant?.();
      if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
        throw new Error('Die Weltverschiebung ist wegen einer nicht invertierbaren Elterntransformation nicht möglich.');
      }
      const worldStart = object.getWorldPosition(new THREE.Vector3());
      const localStart = object.parent.worldToLocal(worldStart.clone());
      const localEnd = object.parent.worldToLocal(worldStart.clone().add(worldOffset));
      const localDelta = localEnd.sub(localStart);
      if (![localDelta.x, localDelta.y, localDelta.z].every(Number.isFinite)) {
        throw new Error('Die Weltverschiebung würde ungültige lokale Koordinaten erzeugen.');
      }
      // Erst nach erfolgreicher Berechnung aller Werte das Objekt verändern.
      object.position.add(localDelta);
    } else {
      object.position[axis] += delta;
    }
    if (typeof object.updateMatrixWorld === 'function') object.updateMatrixWorld(true);
    return object;
  }

  // Spiegelt ein vollständiges Objekt um eine Ebene in Weltkoordinaten.
  // Vor dem Ändern wird geprüft, ob die Elternmatrix invertierbar und die
  // resultierende lokale Transformation ohne Scherungsverlust darstellbar ist.
  function reflectObjectInWorldPlane(object, axis, worldCoordinate, THREE) {
    if (!object || !object.position || !THREE?.Matrix4 || !THREE?.Vector3 ||
        !THREE?.Quaternion || !AXES.has(axis) || !Number.isFinite(worldCoordinate)) {
      throw new Error('Ungültige Spiegeltransformation.');
    }
    object.updateMatrixWorld(true);
    const reflection = new THREE.Matrix4();
    if (axis === 'x') reflection.set(
      -1, 0, 0, 2 * worldCoordinate,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1
    );
    else if (axis === 'y') reflection.set(
      1, 0, 0, 0,
      0, -1, 0, 2 * worldCoordinate,
      0, 0, 1, 0,
      0, 0, 0, 1
    );
    else reflection.set(
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, -1, 2 * worldCoordinate,
      0, 0, 0, 1
    );
    const reflectedWorld = reflection.multiply(object.matrixWorld.clone());
    let localMatrix = reflectedWorld;
    if (object.parent) {
      object.parent.updateMatrixWorld(true);
      const determinant = object.parent.matrixWorld.determinant();
      if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
        throw new Error('Die Spiegelung ist wegen einer nicht invertierbaren Elterntransformation nicht möglich.');
      }
      localMatrix = object.parent.matrixWorld.clone().invert().multiply(reflectedWorld);
    }

    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    localMatrix.decompose(position, quaternion, scale);
    const reconstructed = new THREE.Matrix4().compose(position, quaternion, scale);
    const maxError = Math.max(...localMatrix.elements.map((value, index) =>
      Math.abs(value - reconstructed.elements[index])));
    if (!Number.isFinite(maxError) || maxError > 1e-7) {
      throw new Error('Diese Spiegelung würde eine Scherung erzeugen, die das aktuelle Objektformat nicht verlustfrei darstellen kann.');
    }

    // Erst nach allen Prüfungen wird das Objekt verändert.
    object.position.copy(position);
    object.quaternion.copy(quaternion);
    object.scale.copy(scale);
    object.updateMatrix();
    object.updateMatrixWorld(true);
    return object;
  }

  function calculateDeltas(bounds, options = {}) {
    const axis = options.axis;
    const operation = options.operation;
    if (!OPERATIONS.has(operation)) throw new Error('Ungültige Anordnungsaktion.');
    const items = validateBounds(bounds, axis);
    const deltas = items.map(() => 0);

    if (operation === 'align') {
      const mode = options.mode;
      const reference = options.reference;
      if (!['min', 'center', 'max'].includes(mode) || !['first', 'common'].includes(reference)) {
        throw new Error('Ungültige Ausrichtung oder Referenz.');
      }
      const values = items.map(item => mode === 'min' ? item.min : mode === 'max' ? item.max : item.center);
      const target = reference === 'first'
        ? values[0]
        : mode === 'min' ? Math.min(...values)
          : mode === 'max' ? Math.max(...values)
            : (Math.min(...items.map(item => item.min)) + Math.max(...items.map(item => item.max))) / 2;
      values.forEach((value, index) => {
        if (reference !== 'first' || index !== 0) deltas[index] = target - value;
      });
      return deltas;
    }

    const ordered = items.slice().sort((a, b) => a.center - b.center || a.index - b.index);
    if (operation === 'distribute') {
      const totalWidth = ordered.reduce((sum, item) => sum + item.width, 0);
      const outerSpan = ordered[ordered.length - 1].max - ordered[0].min;
      const gap = (outerSpan - totalWidth) / (ordered.length - 1);
      const tolerance = Number.isFinite(options.overlapTolerance) && options.overlapTolerance >= 0
        ? options.overlapTolerance : 1e-9;
      if (gap < -tolerance) {
        throw new Error('Verteilen nicht möglich: Zwischen den äusseren Objekten ist nicht genug Platz.');
      }
      let cursor = ordered[0].max;
      ordered.slice(1, -1).forEach(item => {
        const delta = cursor + Math.max(0, gap) - item.min;
        deltas[item.index] = delta;
        cursor = item.max + delta;
      });
      return deltas;
    }

    const gap = Number(options.gap);
    if (!Number.isFinite(gap) || gap < 0) {
      throw new Error('Der Abstand muss eine nicht negative, endliche Zahl sein.');
    }
    let cursor = ordered[0].max;
    ordered.slice(1).forEach(item => {
      const delta = cursor + gap - item.min;
      deltas[item.index] = delta;
      cursor = item.max + delta;
    });
    return deltas;
  }

  return Object.freeze({ calculateDeltas, applyWorldDelta, reflectObjectInWorldPlane });
});
