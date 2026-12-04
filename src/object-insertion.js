(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SILMOObjectInsertion = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function insertMany(copies, scene, objects, snapshotApi) {
    if (!Array.isArray(copies) || !copies.length || !scene?.add || !scene?.remove ||
        !Array.isArray(objects) || !snapshotApi?.disposeSnapshot) {
      throw new Error('Objektgruppe kann nicht sicher eingefügt werden.');
    }
    try {
      copies.forEach(copy => {
        if (!copy) throw new Error('Einzufügendes Objekt fehlt.');
        scene.add(copy);
        objects.push(copy);
      });
      return copies;
    } catch (error) {
      copies.forEach(copy => {
        try { scene.remove(copy); } catch (_) {}
        const index = objects.indexOf(copy);
        if (index >= 0) objects.splice(index, 1);
      });
      try { snapshotApi.disposeSnapshot(copies); } catch (_) {}
      throw error;
    }
  }

  return Object.freeze({ insertMany });
});
