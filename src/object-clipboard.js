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
    try { snapshotApi?.disposeSnapshot?.(items); } catch (_) {
      // Aufräumen ist Best Effort: Fehler dürfen den aktiven Clipboard-Inhalt nicht beschädigen.
    }
  }

  function replace(currentItems, nextItems, snapshotApi) {
    if (!Array.isArray(nextItems)) {
      throw new Error('Neuer Zwischenablageinhalt ist ungültig.');
    }
    // Erst wurde nextItems vollständig erfasst. Danach darf ein Fehler beim
    // Freigeben des alten Inhalts den Wechsel nicht mehr verhindern.
    dispose(currentItems, snapshotApi);
    return nextItems;
  }

  function paste(items, THREE, restoreApi, offset = 0.3) {
    if (!Array.isArray(items) || !items.length || !restoreApi?.restoreMany ||
        !Number.isFinite(offset)) {
      throw new Error('Zwischenablage enthält keine gültigen Objekte.');
    }
    const copies = restoreApi.restoreMany(items, THREE);
    if (!Array.isArray(copies) || copies.length !== items.length) {
      if (Array.isArray(copies)) disposeCopies(copies);
      throw new Error('Wiederherstellung lieferte keine vollständige Objektgruppe.');
    }
    try {
      copies.forEach(copy => {
        if (!copy || !copy.position || !copy.userData || typeof copy.userData !== 'object') {
          throw new Error('Wiederhergestelltes Objekt ist unvollständig.');
        }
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
      disposeCopies(copies);
      throw error;
    }
  }

  function disposeCopies(copies) {
    const geometries = new Set();
    const materials = new Set();
    copies.forEach(copy => {
      if (copy?.geometry) geometries.add(copy.geometry);
      const entries = Array.isArray(copy?.material) ? copy.material : [copy?.material];
      entries.forEach(material => { if (material) materials.add(material); });
    });
    geometries.forEach(geometry => { try { geometry.dispose?.(); } catch (_) {} });
    materials.forEach(material => { try { material.dispose?.(); } catch (_) {} });
  }

  return Object.freeze({ capture, dispose, replace, paste });
});
