(() => {
  function resolveTriangle(geometry, faceIndex, matrixWorld, THREE) {
    if (!geometry || !THREE?.Vector3 || !Number.isInteger(faceIndex) || faceIndex < 0) return null;
    const positions = geometry.getAttribute?.('position');
    if (!positions || positions.itemSize !== 3 || !Number.isInteger(positions.count) || positions.count < 3) return null;
    const index = geometry.index || null;
    const triangleCount = Math.floor((index ? index.count : positions.count) / 3);
    if (faceIndex >= triangleCount) return null;
    const offset = faceIndex * 3;
    const vertexIndices = index
      ? [index.getX(offset), index.getX(offset + 1), index.getX(offset + 2)]
      : [offset, offset + 1, offset + 2];
    if (!vertexIndices.every(value => Number.isInteger(value) && value >= 0 && value < positions.count)) return null;
    const transform = matrixWorld || new THREE.Matrix4();
    if (!transform?.elements || transform.elements.length !== 16 ||
        !transform.elements.every(Number.isFinite)) return null;
    const vertices = vertexIndices.map(vertexIndex =>
      new THREE.Vector3().fromBufferAttribute(positions, vertexIndex).applyMatrix4(transform));
    if (vertices.some(point => ![point.x, point.y, point.z].every(Number.isFinite))) return null;
    const cross = new THREE.Vector3()
      .subVectors(vertices[1], vertices[0])
      .cross(new THREE.Vector3().subVectors(vertices[2], vertices[0]));
    const doubleArea = cross.length();
    if (!Number.isFinite(doubleArea) || doubleArea <= 1e-12) return null;
    return {
      faceIndex,
      vertexIndices,
      vertices: vertices.map(point => point.toArray()),
      normal: cross.multiplyScalar(1 / doubleArea).toArray(),
      areaWorldUnits2: doubleArea * 0.5
    };
  }

  function createOverlayGeometry(triangle, THREE) {
    if (!triangle || !Array.isArray(triangle.vertices) || triangle.vertices.length !== 3 ||
        !triangle.vertices.every(point => Array.isArray(point) && point.length === 3 && point.every(Number.isFinite)) ||
        !THREE?.BufferGeometry || !THREE?.Float32BufferAttribute) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(triangle.vertices.flat(), 3));
    geometry.setIndex([0, 1, 2]);
    geometry.computeVertexNormals();
    return geometry;
  }

  const api = Object.freeze({ resolveTriangle, createOverlayGeometry });
  if (typeof window !== 'undefined') window.SILMOMeshSelection = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
