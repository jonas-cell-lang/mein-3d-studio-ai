(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SILMOBambuStudio = api;
})(globalThis, function () {
  'use strict';

  const MAX_MODEL_BYTES = 64 * 1024 * 1024;
  const ACTIONS = new Set(['profiles', 'open', 'info', 'prepare', 'slice']);

  function normalizeBaseUrl(value) {
    const url = new URL(value || 'http://127.0.0.1:4174');
    if (url.protocol !== 'http:' ||
        !['127.0.0.1', 'localhost'].includes(url.hostname) ||
        url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
        (url.port && url.port !== '4174')) {
      throw new Error('Die Bambu-Verbindung muss auf dem lokalen Laptop unter Port 4174 laufen.');
    }
    return url.origin;
  }

  function validateFile(file) {
    if (!file || typeof file.name !== 'string' || !Number.isFinite(file.size) ||
        file.size <= 0 || file.size > MAX_MODEL_BYTES) {
      throw new Error('Bitte eine gültige STL- oder 3MF-Datei bis maximal 64 MB auswählen.');
    }
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._ -]*\.(stl|3mf)$/i.test(file.name) ||
        file.name.includes('..') || file.name.includes('/') || file.name.includes('\\')) {
      throw new Error('Der Dateiname darf nur Buchstaben, Zahlen, Leerzeichen, Punkt, _ und - enthalten.');
    }
    return file;
  }

  function createClient(options) {
    const settings = options || {};
    const baseUrl = normalizeBaseUrl(settings.baseUrl);
    const fetchImpl = settings.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    if (typeof fetchImpl !== 'function') throw new Error('Fetch wird in diesem Browser nicht unterstützt.');
    let token = typeof settings.token === 'string' ? settings.token : '';

    function setToken(value) {
      if (typeof value !== 'string' || value.length < 32 || value.length > 256 || !/^[a-f0-9]+$/i.test(value)) {
        throw new Error('Das lokale Zugriffstoken hat ein ungültiges Format.');
      }
      token = value;
    }

    function clearToken() { token = ''; }

    async function health() {
      let response;
      try {
        response = await fetchImpl(baseUrl + '/health', {
          method: 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error'
        });
      } catch (_) {
        throw new Error('Der lokale SILMO-Bambu-Dienst ist nicht erreichbar. Starte start-silmo-local.cmd auf dem Windows-Laptop.');
      }
      if (!response.ok) throw new Error('Lokaler Bambu-Dienst antwortet mit HTTP ' + response.status + '.');
      const payload = await response.json();
      if (payload?.ok !== true || payload?.service !== 'SILMO local Bambu bridge') {
        throw new Error('Am lokalen Port 4174 antwortet kein erkannter SILMO-Bambu-Dienst.');
      }
      return payload;
    }

    async function connect() {
      let response;
      try {
        response = await fetchImpl(baseUrl + '/api/bambu/session', {
          method: 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error'
        });
      } catch (_) {
        throw new Error('Die lokale SILMO-Bambu-Sitzung konnte nicht aufgebaut werden. Starte start-silmo-local.cmd.');
      }
      if (!response.ok) throw new Error('Lokale Bambu-Sitzung wurde abgelehnt (HTTP ' + response.status + ').');
      const payload = await response.json();
      if (payload?.ok !== true || typeof payload.token !== 'string' ||
          payload.token.length < 32 || payload.token.length > 256 || !/^[a-f0-9]+$/i.test(payload.token)) {
        throw new Error('Der lokale Dienst hat kein gültiges Sitzungstoken geliefert.');
      }
      setToken(payload.token);
      return { ok: true, connected: true };
    }

    async function request(action, file, processSettings, profileSelection) {
      if (!token) throw new Error('Bitte zuerst das lokale Zugriffstoken aus dem PowerShell-Terminal eingeben.');
      if (action !== 'detect' && !ACTIONS.has(action)) throw new Error('Diese Bambu-Aktion ist nicht freigegeben.');
      const headers = { Authorization: 'Bearer ' + token };
      const options = { method: 'POST', headers, cache: 'no-store', credentials: 'omit', redirect: 'error' };
      if (action !== 'detect' && action !== 'profiles') {
        validateFile(file);
        if (action === 'slice' && processSettings !== undefined) {
          const settings = processSettings;
          const allowed = ['layerHeight', 'wallLoops', 'infillPercent', 'supportEnabled'];
          if (!settings || typeof settings !== 'object' || Array.isArray(settings) ||
              Object.keys(settings).some(key => !allowed.includes(key))) throw new Error('Ungültige Slicing-Einstellungen.');
          if ('layerHeight' in settings && (typeof settings.layerHeight !== 'number' || !Number.isFinite(settings.layerHeight) || settings.layerHeight < 0.04 || settings.layerHeight > 0.4 || Math.abs(settings.layerHeight / 0.01 - Math.round(settings.layerHeight / 0.01)) > 1e-8)) throw new Error('Ungültige Schichthöhe.');
          if ('wallLoops' in settings && (!Number.isInteger(settings.wallLoops) || settings.wallLoops < 1 || settings.wallLoops > 10)) throw new Error('Ungültige Wandlinien.');
          if ('infillPercent' in settings && (!Number.isInteger(settings.infillPercent) || settings.infillPercent < 0 || settings.infillPercent > 100)) throw new Error('Ungültige Fülldichte.');
          if ('supportEnabled' in settings && typeof settings.supportEnabled !== 'boolean') throw new Error('Ungültige Stützstrukturen.');
          headers['X-Process-Settings'] = JSON.stringify(settings);
        }
        if (action === 'slice' && profileSelection !== undefined) {
          const selection = profileSelection;
          if (!selection || typeof selection !== 'object' || Array.isArray(selection) ||
              Object.keys(selection).some(key => !['machineId', 'processId', 'filamentIds'].includes(key))) throw new Error('Ungültige Profilauswahl.');
          for (const key of ['machineId', 'processId']) {
            if (selection[key] && (typeof selection[key] !== 'string' || !/^[a-f0-9]{64}$/i.test(selection[key]))) throw new Error('Ungültige Profil-ID.');
          }
          if (selection.filamentIds !== undefined && (!Array.isArray(selection.filamentIds) || selection.filamentIds.length > 8 || selection.filamentIds.some(id => typeof id !== 'string' || !/^[a-f0-9]{64}$/i.test(id)))) throw new Error('Ungültige Filamentprofilauswahl.');
          headers['X-Profile-Selection'] = JSON.stringify(selection);
        }
        headers['X-File-Name'] = encodeURIComponent(file.name);
        headers['Content-Type'] = 'application/octet-stream';
        options.body = file;
      }
      let response;
      try {
        response = await fetchImpl(baseUrl + '/api/bambu/' + action, options);
      } catch (_) {
        throw new Error('SILMO erreicht die lokale Bambu-Brücke nicht. Prüfe, ob der Dienst auf dem Windows-Laptop läuft.');
      }
      if (!response.ok) {
        let message = 'Bambu Studio hat die Aktion abgelehnt (HTTP ' + response.status + ').';
        try {
          const payload = await response.json();
          if (typeof payload.error === 'string') message = payload.error;
        } catch (_) {}
        throw new Error(message);
      }
      if (action === 'prepare' || action === 'slice') {
        const blob = await response.blob();
        if (!blob.size || blob.size > MAX_MODEL_BYTES * 2) {
          throw new Error('Die zurückgegebene 3MF-Datei ist leer oder zu gross.');
        }
        return blob;
      }
      return response.json();
    }

    return Object.freeze({
      setToken,
      clearToken,
      hasToken: () => token.length > 0,
      health,
      connect,
      detect: () => request('detect'),
      profiles: () => request('profiles'),
      open: file => request('open', file),
      info: file => request('info', file),
      prepare: file => request('prepare', file),
      slice: (file, processSettings, profileSelection) => request('slice', file, processSettings, profileSelection)
    });
  }

  return Object.freeze({ createClient, normalizeBaseUrl, validateFile, MAX_MODEL_BYTES });
});
