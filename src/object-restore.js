(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SILMOObjectRestore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function restore(item, THREE) {
    if (!item || !item.geometry || !THREE?.Mesh) {
      throw new Error('Undo/Redo-Snapshot ist unvollständig.');
    }
    let geometry = null;
    const clonedMaterials = [];
    const materialClones = new Map();
    try {
      geometry = item.geometry.clone();
      const cloneMaterial = material => {
        if (!material || typeof material.clone !== 'function') {
          throw new Error('Undo/Redo-Snapshot enthält ein ungültiges Material.');
        }
        if (materialClones.has(material)) return materialClones.get(material);
        const clone = material.clone();
        materialClones.set(material, clone);
        clonedMaterials.push(clone);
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
      return mesh;
    } catch (error) {
      try { geometry?.dispose(); } catch (_) { /* Materialfreigabe fortsetzen. */ }
      clonedMaterials.forEach(material => {
        try { material.dispose(); } catch (_) { /* Weitere Materialien freigeben. */ }
      });
      throw error;
    }
  }
  return Object.freeze({ restore });
});
