export function createRetainedShape(kernel, shapes, createShape, inspectShape, nextShapeId) {
  if (!kernel || typeof kernel.release !== "function" ||
      !(shapes instanceof Map) || typeof createShape !== "function" ||
      typeof inspectShape !== "function" || typeof nextShapeId !== "function") {
    throw new TypeError("OCCT-Shape-Verwaltung benötigt Kernel, Map und gültige Callbacks.");
  }

  let shape = null;
  try {
    shape = createShape();
    if (shape === null || shape === undefined) {
      throw new Error("OCCT hat keinen Körper erzeugt.");
    }

    const details = inspectShape(shape);
    if (!details || typeof details !== "object" || Array.isArray(details)) {
      throw new Error("OCCT-Körperprüfung lieferte keine gültigen Ergebnisdaten.");
    }

    const shapeId = nextShapeId();
    if (!Number.isSafeInteger(shapeId) || shapeId <= 0 || shapes.has(shapeId)) {
      throw new Error("OCCT-Körperkennung ist ungültig oder bereits vergeben.");
    }

    // Die vom Kernel zurückgegebene Kennung darf die tatsächlich gespeicherte
    // Handle-ID nicht überschreiben.
    const result = { ...details, shapeId };
    shapes.set(shapeId, shape);
    shape = null;
    return result;
  } finally {
    if (shape !== null) {
      try { kernel.release(shape); } catch { /* Cleanup darf den ursprünglichen Fehler nicht verdecken. */ }
    }
  }
}
