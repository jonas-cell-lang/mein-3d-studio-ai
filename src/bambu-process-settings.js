(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SILMOBambuSettings = api;
})(globalThis, function () {
  'use strict';

  // Only explicit, documented process settings are exposed. Printer and
  // filament profiles remain selected by Bambu Studio itself.
  const RULES = Object.freeze({
    layerHeight: { key: 'layer_height', min: 0.04, max: 0.4, step: 0.01 },
    wallLoops: { key: 'wall_loops', min: 1, max: 10, integer: true },
    infillPercent: { key: 'sparse_infill_density', min: 0, max: 100, integer: true },
    supportEnabled: { key: 'enable_support', boolean: true }
  });

  function validateProcessSettings(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new TypeError('Druckeinstellungen müssen als Objekt angegeben werden.');
    }
    const keys = Object.keys(input);
    for (const key of keys) {
      if (!Object.hasOwn(RULES, key)) throw new Error('Nicht unterstützte Druckeinstellung: ' + key);
    }
    const normalized = {};
    for (const [name, value] of Object.entries(input)) {
      const rule = RULES[name];
      if (rule.boolean) {
        if (typeof value !== 'boolean') throw new TypeError(name + ' muss EIN oder AUS sein.');
        normalized[name] = value;
        continue;
      }
      if (typeof value !== 'number' || !Number.isFinite(value) ||
          value < rule.min || value > rule.max ||
          (rule.integer && !Number.isInteger(value))) {
        throw new RangeError(name + ' liegt ausserhalb des erlaubten Bereichs.');
      }
      if (rule.step && Math.abs(value / rule.step - Math.round(value / rule.step)) > 1e-8) {
        throw new RangeError(name + ' muss in Schritten von ' + rule.step + ' mm angegeben werden.');
      }
      normalized[name] = value;
    }
    return Object.freeze(normalized);
  }

  function toCliArguments(input) {
    const settings = validateProcessSettings(input);
    const args = [];
    for (const [name, value] of Object.entries(settings)) {
      const rule = RULES[name];
      args.push('--' + rule.key + '=' + (typeof value === 'boolean' ? (value ? '1' : '0') : String(value)));
    }
    return args;
  }

  return Object.freeze({ validateProcessSettings, toCliArguments, RULES });
});
