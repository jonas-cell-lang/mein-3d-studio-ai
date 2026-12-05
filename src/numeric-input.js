(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SILMONumericInput = api;
})(globalThis, function () {
  const UNITS = Object.freeze({
    mm: { dimension: 'length', factor: 1 },
    cm: { dimension: 'length', factor: 10 },
    m: { dimension: 'length', factor: 1000 },
    in: { dimension: 'length', factor: 25.4 },
    inch: { dimension: 'length', factor: 25.4 },
    deg: { dimension: 'angle', factor: 1 },
    '°': { dimension: 'angle', factor: 1 },
    '%': { dimension: 'percent', factor: 1 }
  });
  const DEFAULT_DIMENSIONS = Object.freeze({ mm: 'length', deg: 'angle', '%': 'percent', '': 'number' });

  function parse(value, options = {}) {
    const expectedUnit = String(options.unit || '').toLowerCase();
    const expectedDimension = DEFAULT_DIMENSIONS[expectedUnit] || 'number';
    const text = String(value ?? '').trim().replace(/\u2212/g, '-');
    if (!text) throw new TypeError('Eingabe ist leer.');
    const match = text.match(/^([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?)\s*([a-z%°]*)$/i);
    if (!match) throw new TypeError('Bitte eine Zahl mit optionaler Einheit eingeben.');
    const numeric = Number(match[1].replace(',', '.'));
    if (!Number.isFinite(numeric)) throw new TypeError('Die Zahl ist nicht endlich.');
    const suffix = match[2].toLowerCase();
    if (!suffix) return numeric;
    const unit = UNITS[suffix];
    if (!unit) throw new TypeError('Unbekannte Einheit: ' + suffix);
    if (unit.dimension !== expectedDimension) {
      throw new TypeError('Diese Eingabe erwartet ' + (expectedUnit || 'eine Zahl') + ', nicht ' + suffix + '.');
    }
    return numeric * unit.factor;
  }

  return Object.freeze({ parse, supportedUnits: Object.freeze(Object.keys(UNITS)) });
});
