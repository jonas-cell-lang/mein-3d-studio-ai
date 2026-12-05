(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SILMOObjectInsertion = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function insertMany(copies, scene, objects, snapshotApi) {
    if (!Array.isArray(copies) || !copies.length || !scene?.add || !scene?.remove ||
        !Array.isArray(scene.children) || !Array.isArray(objects) ||
        !snapshotApi?.disposeSnapshot ||
        copies.some(copy => !copy) ||
        new Set(copies).size !== copies.length ||
        copies.some(copy => objects.includes(copy) || scene.children.includes(copy))) {
      throw new Error('Objektgruppe kann nicht sicher eingefügt werden.');
    }

    try {
      copies.forEach(copy => {
        scene.add(copy);
        if (!scene.children.includes(copy)) {
          throw new Error('Die Szene hat ein Objekt nicht vollständig aufgenommen.');
        }
        objects.push(copy);
      });
      return copies;
    } catch (error) {
      let allDetached = true;
      copies.forEach(copy => {
        try { scene.remove(copy); } catch (_) {}
        const stillAttached = scene.children.includes(copy);
        if (stillAttached) {
          allDetached = false;
          return;
        }
        const index = objects.indexOf(copy);
        if (index >= 0) objects.splice(index, 1);
      });
      // Solange ein Mesh noch in der Szene hängt, müssen seine Ressourcen leben.
      if (allDetached) {
        try { snapshotApi.disposeSnapshot(copies); } catch (_) {}
      }
      throw error;
    }
  }

  return Object.freeze({ insertMany });
});
