(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SILMOObjectClipboard = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function capture(objects, snapshotApi) {
    if (!Array.isArray(objects) || !snapshotApi?.capture) {
      throw new Error('Zwischenablage kann die ausgewählten Objekte nicht erfassen.');
    }
    return snapshotApi.capture(objects);
  }

  function dispose(items, snapshotApi) {
    if (!Array.isArray(items) || !items.length) return;
    snapshotApi?.disposeSnapshot?.(items);
  }

  function paste(items, THREE, restoreApi, offset = 0.3) {
    if (!Array.isArray(items) || !items.length || !restoreApi?.restoreMany ||
        !Number.isFinite(offset)) {
      throw new Error('Zwischenablage enthält keine gültigen Objekte.');
    }
    const copies = restoreApi.restoreMany(items, THREE);
    try {
      copies.forEach(copy => {
        copy.position.x += offset;
        delete copy.userData.groupId;
        delete copy.userData.occtShapeId;
        delete copy.userData.occtVolumeMM3;
        delete copy.userData.occtSource;
        if (copy.userData.geometryKernel === 'occt-wasm') {
          copy.userData.geometryKernel = 'three-mesh-fallback';
        }
        copy.userData.label = copy.userData.label || 'Objekt';
      });
      return copies;
    } catch (error) {
      const geometries = new Set(copies.map(copy => copy.geometry));
      const materials = new Set();
      copies.forEach(copy => (Array.isArray(copy.material) ? copy.material : [copy.material])
        .forEach(material => { if (material) materials.add(material); }));
      geometries.forEach(geometry => { try { geometry.dispose(); } catch (_) {} });
      materials.forEach(material => { try { material.dispose(); } catch (_) {} });
      throw error;
    }
  }

  return Object.freeze({ capture, dispose, paste });
});
