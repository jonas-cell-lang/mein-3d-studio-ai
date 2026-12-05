(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SILMOBambuCompatibility = api;
})(globalThis, function () {
  'use strict';

  function normalizeNames(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(item => typeof item === 'string').map(item => item.trim()).filter(Boolean);
  }

  function checkProfileCompatibility(machine, profile) {
    if (!machine || !profile || !['process', 'filament'].includes(profile.type)) {
      return { status: 'unknown', reason: 'Drucker- oder Profiltyp fehlt.' };
    }
    const condition = typeof profile.compatiblePrintersCondition === 'string'
      ? profile.compatiblePrintersCondition.trim() : '';
    const compatible = normalizeNames(profile.compatiblePrinters);
    if (compatible.length) {
      const machineNames = [machine.name, machine.inherits].filter(value => typeof value === 'string' && value.trim());
      const matches = compatible.some(name => machineNames.some(machineName =>
        name.localeCompare(machineName, undefined, { sensitivity: 'accent' }) === 0));
      if (!matches) {
        return { status: 'incompatible', reason: 'Druckername fehlt in der Kompatibilitätsliste des Profils.' };
      }
      if (condition || (typeof profile.inherits === 'string' && profile.inherits.trim())) {
        return { status: 'unknown', reason: 'Das Profil erbt Einstellungen oder verwendet eine Bedingungsregel; die vollständige Kompatibilität ist nicht sicher ableitbar.' };
      }
      return { status: 'compatible', reason: 'Druckername ist in der Kompatibilitätsliste enthalten.' };
    }
    if (condition || (typeof profile.inherits === 'string' && profile.inherits.trim())) {
      return { status: 'unknown', reason: 'Das Profil erbt Einstellungen oder verwendet eine Bedingungsregel; die vollständige Kompatibilität ist nicht sicher ableitbar.' };
    }
    return { status: 'compatible', reason: 'Das Profil enthält keine Drucker-Einschränkung.' };
  }

  function checkSelection(machine, processProfile, filamentProfiles) {
    const checks = [];
    if (processProfile) checks.push({ profile: processProfile, ...checkProfileCompatibility(machine, processProfile) });
    for (const profile of Array.isArray(filamentProfiles) ? filamentProfiles : []) {
      checks.push({ profile, ...checkProfileCompatibility(machine, profile) });
    }
    return {
      status: checks.some(item => item.status === 'incompatible') ? 'incompatible'
        : checks.some(item => item.status === 'unknown') ? 'unknown' : 'compatible',
      checks
    };
  }

  return Object.freeze({ checkProfileCompatibility, checkSelection });
});
