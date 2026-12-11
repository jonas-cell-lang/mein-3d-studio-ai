(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SILMOObjectTransform = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const AXES = new Set(['x', 'y', 'z']);
  function normalizeSelection(objects) {
    const unique = [...new Set(objects || [])];
    return unique.filter(object => {
      let parent = object?.parent;
      while (parent) {
        if (unique.includes(parent)) return false;
        parent = parent.parent;
      }
      return true;
    });
  }
  function validate(objects, THREE) {
    if (!Array.isArray(objects) || !objects.length || !THREE?.Vector3 || !THREE?.Matrix4) {
      throw new Error('Für die Gruppentransformation werden Objekte und eine 3D-Engine benötigt.');
    }
    if (objects.some(object => !object?.position || !object?.matrixWorld || !object?.updateMatrixWorld)) {
      throw new Error('Mindestens ein Objekt besitzt keine gültige 3D-Transformation.');
    }
  }
  function getWorldSelectionCenter(objects, THREE) {
    validate(objects, THREE);
    objects = normalizeSelection(objects);
    const center = new THREE.Vector3();
    objects.forEach(object => {
      object.updateMatrixWorld(true);
      center.add(object.getWorldPosition(new THREE.Vector3()));
    });
    return center.multiplyScalar(1 / objects.length);
  }
  function worldToLocalPosition(parent, worldPosition, THREE) {
    parent.updateMatrixWorld(true);
    const matrix = parent.matrixWorld;
    const determinant = matrix?.determinant?.();
    if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
      throw new Error('Die Weltverschiebung ist wegen einer nicht invertierbaren Elterntransformation nicht möglich.');
    }
    const local = worldPosition.clone().applyMatrix4(matrix.clone().invert());
    if (![local.x, local.y, local.z].every(Number.isFinite)) {
      throw new Error('Die Weltverschiebung würde ungültige lokale Koordinaten erzeugen.');
    }
    return local;
  }
  function setObjectWorldPosition(object, worldPosition, THREE) {
    validate([object], THREE);
    if (!worldPosition || ![worldPosition.x,worldPosition.y,worldPosition.z].every(Number.isFinite)) {
      throw new Error('Ungültige Weltposition.');
    }
    const target = new THREE.Vector3(worldPosition.x, worldPosition.y, worldPosition.z);
    if (object.parent) {
      object.position.copy(worldToLocalPosition(object.parent, target, THREE));
    } else {
      object.position.copy(target);
    }
    object.updateMatrix();
    object.updateMatrixWorld(true);
    return object;
  }
  function translateObjectAlongWorldAxis(object, axis, distance, THREE) {
    validate([object], THREE);
    if (!AXES.has(axis) || !Number.isFinite(distance)) throw new Error('Ungültige Weltverschiebung.');
    object.updateMatrixWorld(true);
    const worldPosition = object.getWorldPosition(new THREE.Vector3());
    worldPosition[axis] += distance;
    if (object.parent) {
      object.position.copy(worldToLocalPosition(object.parent, worldPosition, THREE));
    } else {
      object.position.copy(worldPosition);
    }
    object.updateMatrix();
    object.updateMatrixWorld(true);
    return object;
  }
  function translateSelectionAlongWorldAxis(objects, axis, distance, THREE) {
    validate(objects, THREE);
    if (!AXES.has(axis) || !Number.isFinite(distance)) throw new Error('Ungültige Verschiebung der Auswahl.');
    const targets = normalizeSelection(objects);
    // Alle Zielpositionen vorab berechnen. Eine singuläre Gruppenmatrix darf
    // nicht dazu führen, dass nur ein Teil der Auswahl verschoben wird.
    const prepared = targets.map(object => {
      object.updateMatrixWorld(true);
      const worldPosition = object.getWorldPosition(new THREE.Vector3());
      worldPosition[axis] += distance;
      const localPosition = object.parent
        ? worldToLocalPosition(object.parent, worldPosition, THREE)
        : worldPosition;
      return { object, localPosition };
    });
    prepared.forEach(({ object, localPosition }) => {
      object.position.copy(localPosition);
      object.updateMatrix();
      object.updateMatrixWorld(true);
    });
    return getWorldSelectionCenter(targets, THREE);
  }
  function scaleSelectionAroundWorldCenter(objects, factor, THREE) {
    validate(objects, THREE);
    if (!Number.isFinite(factor) || factor < 0.01 || factor > 100) {
      throw new Error('Der Skalierungsfaktor der Auswahl muss zwischen 1 % und 10000 % liegen.');
    }
    const targets = normalizeSelection(objects);
    const pivot = getWorldSelectionCenter(targets, THREE);
    const prepared = targets.map(object => {
      object.updateMatrixWorld(true);
      const worldPosition = object.getWorldPosition(new THREE.Vector3());
      worldPosition.sub(pivot).multiplyScalar(factor).add(pivot);
      const scale = object.scale.clone().multiplyScalar(factor);
      let localPosition = worldPosition.clone();
      if (object.parent) {
        object.parent.updateMatrixWorld(true);
        const determinant = object.parent.matrixWorld.determinant();
        if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
          throw new Error('Die Gruppenskalierung ist wegen einer nicht invertierbaren Elterntransformation nicht möglich.');
        }
        localPosition.applyMatrix4(object.parent.matrixWorld.clone().invert());
      }
      if (![scale.x, scale.y, scale.z, worldPosition.x, worldPosition.y, worldPosition.z,
        localPosition.x, localPosition.y, localPosition.z].every(Number.isFinite)) {
        throw new Error('Die Gruppenskalierung würde ungültige Transformationswerte erzeugen.');
      }
      return { object, localPosition, scale };
    });
    // Erst nachdem jede Zieltransformation berechnet und geprüft wurde,
    // werden sämtliche Objekte verändert. So gibt es keine halbe Gruppenskalierung.
    prepared.forEach(({ object, localPosition, scale }) => {
      object.position.copy(localPosition);
      object.scale.copy(scale);
      object.updateMatrix();
      object.updateMatrixWorld(true);
    });
    return pivot;
  }
  function getWorldBounds(object, THREE) {
    validate([object], THREE);
    if (!THREE.Box3) throw new Error('Für Weltgrenzen wird Box3 benötigt.');
    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty() || ![bounds.min.x,bounds.min.y,bounds.min.z,bounds.max.x,bounds.max.y,bounds.max.z].every(Number.isFinite)) {
      throw new Error('Das Objekt besitzt keine gültigen Weltgrenzen.');
    }
    return bounds;
  }
  function placeObjectOnWorldPlane(object, axis, coordinate, THREE) {
    if (!AXES.has(axis) || !Number.isFinite(coordinate)) throw new Error('Ungültige Auflageebene.');
    const bounds = getWorldBounds(object, THREE);
    translateObjectAlongWorldAxis(object, axis, coordinate - bounds.min[axis], THREE);
    return getWorldBounds(object, THREE);
  }
  function preserveWorldMinimumAfterTransform(object, axis, previousMinimum, THREE) {
    if (!AXES.has(axis) || !Number.isFinite(previousMinimum)) throw new Error('Ungültige Positionserhaltung.');
    const bounds = getWorldBounds(object, THREE);
    translateObjectAlongWorldAxis(object, axis, previousMinimum - bounds.min[axis], THREE);
    return getWorldBounds(object, THREE);
  }
  function rotateAroundWorldCenter(objects, axis, radians, THREE) {
    validate(objects, THREE);
    if (!AXES.has(axis) || !Number.isFinite(radians)) throw new Error('Ungültige Gruppenrotation.');
    objects = normalizeSelection(objects);
    const pivot = getWorldSelectionCenter(objects, THREE);
    const direction = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
    const rotation = new THREE.Matrix4().makeRotationAxis(direction, radians);
    const toPivot = new THREE.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z);
    const fromPivot = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);
    const prepared = objects.map(object => {
      object.updateMatrixWorld(true);
      const world = toPivot.clone().multiply(rotation).multiply(fromPivot).multiply(object.matrixWorld.clone());
      let local = world;
      if (object.parent) {
        const parentMatrix = object.parent.matrixWorld;
        const determinant = parentMatrix?.determinant?.();
        if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
          throw new Error('Die Gruppenrotation ist wegen einer nicht invertierbaren Elterntransformation nicht möglich.');
        }
        local = parentMatrix.clone().invert().multiply(world);
      }
      const position = new THREE.Vector3();
      const quaternion = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      local.decompose(position, quaternion, scale);
      const reconstructed = new THREE.Matrix4().compose(position, quaternion, scale);
      const maxError = Math.max(...local.elements.map((value, index) => Math.abs(value - reconstructed.elements[index])));
      if (!Number.isFinite(maxError) || maxError > 1e-7) {
        throw new Error('Diese Drehung würde eine Scherung erzeugen, die das aktuelle Objektformat nicht verlustfrei darstellen kann.');
      }
      return { object, position, quaternion, scale };
    });
    prepared.forEach(({ object, position, quaternion, scale }) => {
      object.position.copy(position);
      object.quaternion.copy(quaternion);
      object.scale.copy(scale);
      object.updateMatrix();
      object.updateMatrixWorld(true);
    });
    return pivot;
  }
  return Object.freeze({ normalizeSelection, getWorldSelectionCenter, setObjectWorldPosition, translateObjectAlongWorldAxis, translateSelectionAlongWorldAxis, scaleSelectionAroundWorldCenter, getWorldBounds, placeObjectOnWorldPlane, preserveWorldMinimumAfterTransform, rotateAroundWorldCenter });
});
