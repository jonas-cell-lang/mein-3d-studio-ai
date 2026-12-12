(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SILMOResourceLifecycle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function disposeIfUnused(object, remainingObjects) {
    const remaining = Array.isArray(remainingObjects) ? remainingObjects : [];
    const geometry = object && object.geometry;
    if (geometry && !remaining.some(candidate => candidate && candidate !== object && candidate.geometry === geometry)) {
      try { geometry.dispose(); } catch (_) { /* Weitere Ressourcen trotzdem freigeben. */ }
    }
    const materialValue = object && object.material;
    const materials = Array.isArray(materialValue) ? materialValue : [materialValue];
    const uniqueMaterials = new Set(materials.filter(Boolean));
    uniqueMaterials.forEach(material => {
      const isStillUsed = remaining.some(candidate => {
        if (!candidate || candidate === object) return false;
        const candidateValue = candidate.material;
        return Array.isArray(candidateValue) ? candidateValue.includes(material) : candidateValue === material;
      });
      if (!isStillUsed) {
        try { material.dispose(); } catch (_) { /* Andere Materialien unabhängig freigeben. */ }
      }
    });
  }
  return Object.freeze({ disposeIfUnused });
});
