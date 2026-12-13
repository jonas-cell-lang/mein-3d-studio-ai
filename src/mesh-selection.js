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

  // Liefert nur echte Feature-Kanten: offene Randkanten und Kanten zwischen
  // nicht koplanaren Dreiecken. Interne Triangulierungsdiagonalen bleiben weg.
  // Die Ausgabe liegt bereits in Weltkoordinaten und ist deshalb unabhängig
  // von Position, Rotation und Skalierung des Quellobjekts.
  function resolveFeatureEdges(geometry, matrixWorld, THREE, options = {}) {
    if (!geometry || !THREE?.Vector3 || !THREE?.Matrix4) return [];
    const positions = geometry.getAttribute?.('position');
    if (!positions || positions.itemSize !== 3 || !Number.isInteger(positions.count) || positions.count < 3) return [];
    const index = geometry.index || null;
    const sourceCount = index ? index.count : positions.count;
    if (!Number.isInteger(sourceCount) || sourceCount < 3 || sourceCount % 3 !== 0) return [];
    const transform = matrixWorld || new THREE.Matrix4();
    if (!transform?.elements || transform.elements.length !== 16 ||
        !transform.elements.every(Number.isFinite)) return [];
    const weldTolerance = Number.isFinite(options.weldTolerance) && options.weldTolerance > 0
      ? options.weldTolerance : 1e-5;
    const angleDegrees = Number.isFinite(options.angleDegrees)
      ? Math.min(180, Math.max(0, options.angleDegrees)) : 30;
    const cosineThreshold = Math.cos(angleDegrees * Math.PI / 180);
    const worldVertices = new Array(positions.count);
    const welded = new Array(positions.count);
    const coordinates = [];
    const vertexByKey = new Map();
    for (let i = 0; i < positions.count; i++) {
      const point = new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(transform);
      if (![point.x, point.y, point.z].every(Number.isFinite)) return [];
      worldVertices[i] = point;
      const key = [point.x, point.y, point.z].map(value => Math.round(value / weldTolerance)).join(':');
      let weldedIndex = vertexByKey.get(key);
      if (weldedIndex === undefined) {
        weldedIndex = coordinates.length;
        vertexByKey.set(key, weldedIndex);
        coordinates.push(point.toArray());
      }
      welded[i] = weldedIndex;
    }
    const edges = new Map();
    for (let offset = 0; offset < sourceCount; offset += 3) {
      const source = [0, 1, 2].map(i => index ? index.getX(offset + i) : offset + i);
      if (!source.every(value => Number.isInteger(value) && value >= 0 && value < positions.count)) return [];
      const ids = source.map(value => welded[value]);
      if (new Set(ids).size !== 3) continue;
      const a = worldVertices[source[0]], b = worldVertices[source[1]], c = worldVertices[source[2]];
      const normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      const length = normal.length();
      if (!Number.isFinite(length) || length <= 1e-12) continue;
      normal.multiplyScalar(1 / length);
      for (const [from, to] of [[ids[0], ids[1]], [ids[1], ids[2]], [ids[2], ids[0]]]) {
        const low = Math.min(from, to), high = Math.max(from, to);
        const key = low + ':' + high;
        let edge = edges.get(key);
        if (!edge) {
          edge = { a: low, b: high, normals: [] };
          edges.set(key, edge);
        }
        edge.normals.push(normal.toArray());
      }
    }
    const result = [];
    for (const [key, edge] of edges) {
      let feature = edge.normals.length === 1;
      if (!feature && edge.normals.length > 1) {
        outer: for (let i = 0; i < edge.normals.length; i++) {
          for (let j = i + 1; j < edge.normals.length; j++) {
            const a = edge.normals[i], b = edge.normals[j];
            if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] <= cosineThreshold) {
              feature = true;
              break outer;
            }
          }
        }
      }
      if (!feature) continue;
      const start = coordinates[edge.a].slice();
      const end = coordinates[edge.b].slice();
      const lengthWorldUnits = new THREE.Vector3(...start).distanceTo(new THREE.Vector3(...end));
      if (!Number.isFinite(lengthWorldUnits) || lengthWorldUnits <= 1e-12) continue;
      result.push({
        edgeIndex: result.length,
        key,
        start,
        end,
        midpoint: start.map((value, i) => (value + end[i]) / 2),
        boundary: edge.normals.length === 1,
        adjacentFaceCount: edge.normals.length,
        lengthWorldUnits
      });
    }
    return result;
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

  function createEdgeOverlayGeometry(edges, THREE) {
    if (!Array.isArray(edges) || !edges.length ||
        !edges.every(edge => edge && Array.isArray(edge.start) && Array.isArray(edge.end) &&
          edge.start.length === 3 && edge.end.length === 3 &&
          edge.start.every(Number.isFinite) && edge.end.every(Number.isFinite)) ||
        !THREE?.BufferGeometry || !THREE?.Float32BufferAttribute) return null;
    const positions = [];
    for (const edge of edges) positions.push(...edge.start, ...edge.end);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeBoundingSphere();
    return geometry;
  }

  const api = Object.freeze({
    resolveTriangle,
    resolveFeatureEdges,
    createOverlayGeometry,
    createEdgeOverlayGeometry
  });
  if (typeof window !== 'undefined') window.SILMOMeshSelection = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();