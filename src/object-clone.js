(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SILMOObjectClone = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function cloneMany(sources, THREE, offset = 0.3) {
    if (!Array.isArray(sources) || !THREE?.Mesh || !Number.isFinite(offset)) {
      throw new Error('Objektkopie benötigt gültige Objekte und eine gültige Verschiebung.');
    }
    const geometries = new Map();
    const materials = new Map();
    const clones = [];
    try {
      for (const source of sources) {
        if (!source?.geometry || !source.material) {
          throw new Error('Ein Objekt kann nicht kopiert werden: Geometrie oder Material fehlt.');
        }
        const geometry = geometries.has(source.geometry)
          ? geometries.get(source.geometry)
          : source.geometry.clone();
        if (!geometries.has(source.geometry)) geometries.set(source.geometry, geometry);
        const cloneMaterial = original => {
          if (!original || typeof original.clone !== 'function') {
            throw new Error('Ein Objekt enthält ein ungültiges Material.');
          }
          if (materials.has(original)) return materials.get(original);
          const copy = original.clone();
          materials.set(original, copy);
          return copy;
        };
        const material = Array.isArray(source.material)
          ? source.material.map(cloneMaterial)
          : cloneMaterial(source.material);
        const copy = new THREE.Mesh(geometry, material);
        copy.position.copy(source.position);
        copy.position.x += offset;
        copy.rotation.copy(source.rotation);
        copy.scale.copy(source.scale);
        copy.userData = JSON.parse(JSON.stringify(source.userData));
        delete copy.userData.groupId;
        delete copy.userData.occtShapeId;
        delete copy.userData.occtVolumeMM3;
        delete copy.userData.occtSource;
        if (copy.userData.geometryKernel === 'occt-wasm') copy.userData.geometryKernel = 'three-mesh-fallback';
        copy.userData.label = source.userData.label || 'Objekt';
        clones.push(copy);
      }
      return clones;
    } catch (error) {
      new Set(geometries.values()).forEach(geometry => {
        try { geometry.dispose(); } catch (_) { /* continue cleanup */ }
      });
      new Set(materials.values()).forEach(material => {
        try { material.dispose(); } catch (_) { /* continue cleanup */ }
      });
      throw error;
    }
  }
  return Object.freeze({ cloneMany });
});
