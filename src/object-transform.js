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
  return Object.freeze({ getWorldSelectionCenter, translateObjectAlongWorldAxis, rotateAroundWorldCenter });
});
