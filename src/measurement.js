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
  return Object.freeze({ distance, formatLength, createMeasurement, supportedUnits: Object.freeze(Object.keys(UNIT_FACTORS)) });
});
