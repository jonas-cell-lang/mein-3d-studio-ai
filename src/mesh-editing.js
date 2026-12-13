(() => {
  function moveVertex(geometry, vertexIndex, localDelta, options = {}) {
    const position = geometry?.getAttribute?.('position');
    if (!position || position.itemSize !== 3 || !Number.isInteger(vertexIndex) ||
        vertexIndex < 0 || vertexIndex >= position.count ||
        !Array.isArray(localDelta) || localDelta.length !== 3 ||
        !localDelta.every(Number.isFinite)) {
      return { ok: false, reason: 'invalid-input', affectedVertexCount: 0 };
    }
    const tolerance = Number.isFinite(options.weldTolerance) && options.weldTolerance > 0
      ? options.weldTolerance : 1e-6;
    const deltaLength = Math.hypot(...localDelta);
    if (!Number.isFinite(deltaLength) || deltaLength <= 1e-12) {
      return { ok: false, reason: 'zero-offset', affectedVertexCount: 0 };
    }
    const origin = [position.getX(vertexIndex), position.getY(vertexIndex), position.getZ(vertexIndex)];
    if (!origin.every(Number.isFinite)) {
      return { ok: false, reason: 'invalid-source-vertex', affectedVertexCount: 0 };
    }
    const toleranceSquared = tolerance * tolerance;
    const matches = [];
    for (let i = 0; i < position.count; i++) {
      const dx = position.getX(i) - origin[0];
      const dy = position.getY(i) - origin[1];
      const dz = position.getZ(i) - origin[2];
      if (![dx, dy, dz].every(Number.isFinite)) {
        return { ok: false, reason: 'invalid-position-buffer', affectedVertexCount: 0 };
      }
      if (dx * dx + dy * dy + dz * dz <= toleranceSquared) matches.push(i);
    }
    if (!matches.length) return { ok: false, reason: 'vertex-not-found', affectedVertexCount: 0 };
    for (const index of matches) {
      position.setXYZ(index,
        position.getX(index) + localDelta[0],
        position.getY(index) + localDelta[1],
        position.getZ(index) + localDelta[2]);
    }
    position.needsUpdate = true;
    if (geometry.index && typeof geometry.computeVertexNormals === 'function') geometry.computeVertexNormals();
    if (typeof geometry.computeBoundingBox === 'function') geometry.computeBoundingBox();
    if (typeof geometry.computeBoundingSphere === 'function') geometry.computeBoundingSphere();
    return {
      ok: true,
      affectedVertexCount: matches.length,
      vertexIndices: matches,
      from: origin,
      to: origin.map((value, axis) => value + localDelta[axis])
    };
  }

  const api = Object.freeze({ moveVertex });
  if (typeof window !== 'undefined') window.SILMOMeshEditing = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
