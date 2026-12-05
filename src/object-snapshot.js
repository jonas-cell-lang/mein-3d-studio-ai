(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SILMOObjectSnapshot = api;
})(globalThis, function () {
  function disposeSnapshot(state) {
    const geometries = new Set();
    const materials = new Set();
    for (const item of state || []) {
      if (item.geometry) geometries.add(item.geometry);
      const entries = Array.isArray(item.material) ? item.material : [item.material];
      entries.forEach(material => { if (material) materials.add(material); });
    }
    geometries.forEach(geometry => {
      try { geometry.dispose?.(); } catch { /* best-effort resource cleanup */ }
    });
    materials.forEach(material => {
      try { material.dispose?.(); } catch { /* continue releasing remaining materials */ }
    });
  }

  function capture(objects) {
    const snapshots = [];
    const geometryClones = new Map();
    const materialClones = new Map();
    try {
      for (const obj of objects) {
        let geometry = null;
        let createdGeometry = false;
        const createdMaterials = [];
        try {
          if (geometryClones.has(obj.geometry)) {
            geometry = geometryClones.get(obj.geometry);
          } else {
            geometry = obj.geometry.clone();
            geometryClones.set(obj.geometry, geometry);
            createdGeometry = true;
          }
          const cloneMaterial = source => {
            if (materialClones.has(source)) return materialClones.get(source);
            const clone = source.clone();
            materialClones.set(source, clone);
            createdMaterials.push(clone);
            return clone;
          };
          let material;
          if (Array.isArray(obj.material)) {
            material = [];
            for (const entry of obj.material) material.push(cloneMaterial(entry));
          } else {
            material = cloneMaterial(obj.material);
          }
          snapshots.push({
            geometry, material,
            position: obj.position.clone(),
            rotation: obj.rotation.clone(),
            scale: obj.scale.clone(),
            userData: JSON.parse(JSON.stringify(obj.userData))
          });
        } catch (error) {
          if (createdGeometry) {
            try { geometry?.dispose?.(); } catch { /* release materials too */ }
          }
          createdMaterials.forEach(entry => {
            try { entry.dispose?.(); } catch { /* continue cleanup */ }
          });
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
