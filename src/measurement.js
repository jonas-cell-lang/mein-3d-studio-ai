(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SILMOMeasurement = api;
})(globalThis, function () {
  const UNIT_FACTORS = Object.freeze({ mm: 1, cm: 10, m: 1000, in: 25.4 });
  function vector(value, label) {
    const result = Array.isArray(value) ? value.slice(0, 3) :
      value && typeof value === 'object' ? [value.x, value.y, value.z] : null;
    if (!result || result.length !== 3 || !result.every(Number.isFinite)) {
      throw new TypeError(label + ' muss drei endliche Koordinaten enthalten.');
    }
    return result;
  }
  function distance(a, b) {
    const start = vector(a, 'Startpunkt'), end = vector(b, 'Endpunkt');
    return Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]);
  }
  function formatLength(distanceMM, unit = 'mm', locale = 'de-CH') {
    if (!Number.isFinite(distanceMM) || distanceMM < 0) throw new RangeError('Messlänge muss eine endliche, nicht negative Zahl sein.');
    const factor = UNIT_FACTORS[unit];
    if (!factor) throw new TypeError('Unbekannte Messeinheit: ' + unit);
    const value = distanceMM / factor;
    const digits = unit === 'mm' ? 2 : unit === 'cm' ? 3 : unit === 'm' ? 4 : 4;
    const formatted = new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);
    return formatted + ' ' + unit;
  }
  function createMeasurement(start, end) {
    const a = vector(start, 'Startpunkt'), b = vector(end, 'Endpunkt');
    const distanceMM = distance(a, b) * 10; // SILMO uses 10 mm per Three.js world unit.
    return Object.freeze({
      start: Object.freeze(a),
      end: Object.freeze(b),
      distanceMM,
      midpoint: Object.freeze(a.map((value, index) => (value + b[index]) / 2))
    });
  }

  function angle(a, vertex, c) {
    const p = vector(a, 'Erster Winkelpunkt'), v = vector(vertex, 'Winkel-Ecke'), q = vector(c, 'Dritter Winkelpunkt');
    const u = p.map((value, i) => value - v[i]), w = q.map((value, i) => value - v[i]);
    const lu = Math.hypot(...u), lw = Math.hypot(...w);
    if (lu < 1e-9 || lw < 1e-9) throw new RangeError('Winkelpunkte dürfen nicht zusammenfallen.');
    const cosine = Math.max(-1, Math.min(1, u.reduce((sum, value, i) => sum + value * w[i], 0) / (lu * lw)));
    return Math.acos(cosine) * 180 / Math.PI;
  }
  function circleThroughThreePoints(a, b, c) {
    const p = vector(a, 'Kreispunkt 1'), q = vector(b, 'Kreispunkt 2'), r = vector(c, 'Kreispunkt 3');
    const u = q.map((value, i) => value - p[i]), v = r.map((value, i) => value - p[i]);
    const cross = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    const crossSq = cross.reduce((sum, value) => sum + value*value, 0);
    if (crossSq < 1e-16) throw new RangeError('Die drei Kreispunkte liegen nahezu auf einer Geraden.');
    const uSq = u.reduce((sum, value) => sum + value*value, 0);
    const vSq = v.reduce((sum, value) => sum + value*value, 0);
    const vxCross = [v[1]*cross[2]-v[2]*cross[1], v[2]*cross[0]-v[0]*cross[2], v[0]*cross[1]-v[1]*cross[0]];
    const crossXu = [cross[1]*u[2]-cross[2]*u[1], cross[2]*u[0]-cross[0]*u[2], cross[0]*u[1]-cross[1]*u[0]];
    const offset = vxCross.map((value, i) => (value*uSq + crossXu[i]*vSq) / (2*crossSq));
    const center = p.map((value, i) => value + offset[i]);
    const radius = Math.hypot(...offset);
    const normalLength = Math.sqrt(crossSq);
    return Object.freeze({ center: Object.freeze(center), normal: Object.freeze(cross.map(value => value/normalLength)), radius, radiusMM: radius*10, diameterMM: radius*20 });
  }
  function createAngleMeasurement(a, vertex, c) {
    const points = [vector(a, 'Punkt 1'), vector(vertex, 'Winkel-Ecke'), vector(c, 'Punkt 3')];
    return Object.freeze({ kind: 'angle', points: Object.freeze(points.map(Object.freeze)), angleDeg: angle(...points) });
  }
  function createCircleMeasurement(a, b, c) {
    const points = [vector(a, 'Kreispunkt 1'), vector(b, 'Kreispunkt 2'), vector(c, 'Kreispunkt 3')];
    return Object.freeze({ kind: 'circle', points: Object.freeze(points.map(Object.freeze)), ...circleThroughThreePoints(...points) });
  }
  function formatAngle(value, locale = 'de-CH') {
    if (!Number.isFinite(value) || value < 0 || value > 180) throw new RangeError('Winkel muss zwischen 0° und 180° liegen.');
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value) + '°';
  }
  return Object.freeze({ distance, angle, circleThroughThreePoints, createAngleMeasurement, createCircleMeasurement, formatAngle, formatLength, createMeasurement, supportedUnits: Object.freeze(Object.keys(UNIT_FACTORS)) });
});
