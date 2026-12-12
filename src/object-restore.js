(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SILMOObjectRestore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function restoreMany(items, THREE) {
    if (!Array.isArray(items) || !THREE?.Mesh) {
      throw new Error('Undo/Redo-Snapshot ist unvollständig.');
    }
    const geometryClones = new Map();
    const materialClones = new Map();
    const restored = [];
    try {
      for (const item of items) {
        if (!item || !item.geometry) {
          throw new Error('Undo/Redo-Snapshot ist unvollständig.');
        }
        const geometry = geometryClones.has(item.geometry)
          ? geometryClones.get(item.geometry)
          : item.geometry.clone();
        if (!geometryClones.has(item.geometry)) geometryClones.set(item.geometry, geometry);
        const cloneMaterial = source => {
          if (!source || typeof source.clone !== 'function') {
            throw new Error('Undo/Redo-Snapshot enthält ein ungültiges Material.');
          }
          if (materialClones.has(source)) return materialClones.get(source);
          const clone = source.clone();
          materialClones.set(source, clone);
          return clone;
        };
        const material = Array.isArray(item.material)
          ? item.material.map(cloneMaterial)
          : cloneMaterial(item.material);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.copy(item.position);
        mesh.rotation.copy(item.rotation);
        mesh.scale.copy(item.scale);
        mesh.userData = JSON.parse(JSON.stringify(item.userData));
        restored.push(mesh);
      }
      return restored;
    } catch (error) {
      new Set(geometryClones.values()).forEach(geometry => {
        try { geometry.dispose(); } catch (_) { /* continue resource cleanup */ }
      });
      new Set(materialClones.values()).forEach(material => {
        try { material.dispose(); } catch (_) { /* continue resource cleanup */ }
      });
      throw error;
    }
  }

  function restore(item, THREE) {
    return restoreMany([item], THREE)[0];
  }

  return Object.freeze({ restore, restoreMany });
});
