(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SILMOObjectSnapshot = api;
})(globalThis, function () {
  function disposeSnapshot(state) {
    for (const item of state || []) {
      try { item.geometry?.dispose?.(); } catch { /* best-effort resource cleanup */ }
      const materials = Array.isArray(item.material) ? item.material : [item.material];
      materials.forEach(material => {
        try { material?.dispose?.(); } catch { /* continue releasing remaining materials */ }
      });
    }
  }

  function capture(objects) {
    const snapshots = [];
    try {
      for (const obj of objects) {
        let geometry = null;
        let material = null;
        try {
          geometry = obj.geometry.clone();
          if (Array.isArray(obj.material)) {
            material = [];
            for (const entry of obj.material) material.push(entry.clone());
          } else {
            material = obj.material.clone();
          }
          snapshots.push({
            geometry, material,
            position: obj.position.clone(),
            rotation: obj.rotation.clone(),
            scale: obj.scale.clone(),
            userData: JSON.parse(JSON.stringify(obj.userData))
          });
        } catch (error) {
          disposeSnapshot([{ geometry, material }]);
          throw error;
        }
      }
      return snapshots;
    } catch (error) {
      disposeSnapshot(snapshots);
      throw error;
    }
  }
  return Object.freeze({ capture, disposeSnapshot });
});
