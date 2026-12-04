(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SILMOObjectTransform = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const AXES = new Set(['x', 'y', 'z']);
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
    const center = new THREE.Vector3();
    objects.forEach(object => {
      object.updateMatrixWorld(true);
      center.add(object.getWorldPosition(new THREE.Vector3()));
    });
    return center.multiplyScalar(1 / objects.length);
  }
  function setObjectWorldPosition(object, worldPosition, THREE) {
    validate([object], THREE);
    if (!worldPosition || ![worldPosition.x,worldPosition.y,worldPosition.z].every(Number.isFinite)) {
      throw new Error('Ungültige Weltposition.');
    }
    const target = new THREE.Vector3(worldPosition.x, worldPosition.y, worldPosition.z);
    if (object.parent) {
      object.parent.updateMatrixWorld(true);
      object.position.copy(object.parent.worldToLocal(target));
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
      object.parent.updateMatrixWorld(true);
      object.position.copy(object.parent.worldToLocal(worldPosition));
    } else {
      object.position.copy(worldPosition);
    }
    object.updateMatrix();
    object.updateMatrixWorld(true);
    return object;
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
    const pivot = getWorldSelectionCenter(objects, THREE);
    const direction = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
    const rotation = new THREE.Matrix4().makeRotationAxis(direction, radians);
    const toPivot = new THREE.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z);
    const fromPivot = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);
    objects.forEach(object => {
      object.updateMatrixWorld(true);
      const world = toPivot.clone().multiply(rotation).multiply(fromPivot).multiply(object.matrixWorld.clone());
      const local = object.parent
        ? object.parent.matrixWorld.clone().invert().multiply(world)
        : world;
      local.decompose(object.position, object.quaternion, object.scale);
      object.updateMatrix();
      object.updateMatrixWorld(true);
    });
    return pivot;
  }
  return Object.freeze({ getWorldSelectionCenter, setObjectWorldPosition, translateObjectAlongWorldAxis, getWorldBounds, placeObjectOnWorldPlane, preserveWorldMinimumAfterTransform, rotateAroundWorldCenter });
});
