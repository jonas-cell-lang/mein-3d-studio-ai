import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createClient, normalizeBaseUrl, validateFile } = require('../src/bambu-studio.js');

test('browser client only targets the local Windows bridge', () => {
  assert.equal(normalizeBaseUrl(undefined), 'http://127.0.0.1:4174');
  assert.equal(normalizeBaseUrl('http://localhost:4174'), 'http://localhost:4174');
  for (const value of [
    'https://127.0.0.1:4174',
    'http://192.168.1.20:4174',
    'http://127.0.0.1:4175',
    'http://user:pass@127.0.0.1:4174',
    'http://127.0.0.1:4174/path'
  ]) assert.throws(() => normalizeBaseUrl(value));
});

test('browser client validates model files before sending them', () => {
  assert.equal(validateFile({ name: 'gear.stl', size: 1024 }).name, 'gear.stl');
  assert.equal(validateFile({ name: 'part final.3mf', size: 2048 }).name, 'part final.3mf');
  for (const file of [
    null,
    { name: 'model.obj', size: 100 },
    { name: '../model.stl', size: 100 },
    { name: 'x\\\\y.stl', size: 100 },
    { name: 'empty.stl', size: 0 },
    { name: 'huge.stl', size: 64 * 1024 * 1024 + 1 }
  ]) assert.throws(() => validateFile(file));
});

test('browser client keeps its token in memory and requires it for every action', async () => {
  const client = createClient({ fetchImpl: async () => { throw new Error('should not run'); } });
  assert.equal(client.hasToken(), false);
  await assert.rejects(client.detect(), /Zugriffstoken/);
  assert.throws(() => client.setToken('short'));
  client.setToken('a'.repeat(48));
  assert.equal(client.hasToken(), true);
  client.clearToken();
  assert.equal(client.hasToken(), false);
});


test('local bridge health check works before entering the private token', async () => {
  let captured;
  const client = createClient({
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return {
        ok: true,
        json: async () => ({ ok: true, service: 'SILMO local Bambu bridge', platform: 'win32' })
      };
    }
  });
  assert.equal(client.hasToken(), false);
  const result = await client.health();
  assert.equal(result.platform, 'win32');
  assert.equal(captured.url, 'http://127.0.0.1:4174/health');
  assert.equal(captured.options.method, 'GET');
  assert.equal(captured.options.headers, undefined);
  assert.equal(captured.options.credentials, 'omit');
});

test('local bridge health check explains unavailable or unexpected services', async () => {
  const unavailable = createClient({ fetchImpl: async () => { throw new Error('offline'); } });
  await assert.rejects(unavailable.health(), /start-silmo-local.cmd/);
  const unexpected = createClient({
    fetchImpl: async () => ({ ok: true, json: async () => ({ ok: true, service: 'other' }) })
  });
  await assert.rejects(unexpected.health(), /kein erkannter SILMO-Bambu-Dienst/);
});

test('detect request uses local endpoint, bearer token and no credentials', async () => {
  let captured;
  const client = createClient({
    token: 'b'.repeat(48),
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return { ok: true, json: async () => ({ ok: true, action: 'detect' }) };
    }
  });
  const result = await client.detect();
  assert.deepEqual(result, { ok: true, action: 'detect' });
  assert.equal(captured.url, 'http://127.0.0.1:4174/api/bambu/detect');
  assert.equal(captured.options.headers.Authorization, 'Bearer ' + 'b'.repeat(48));
  assert.equal(captured.options.credentials, 'omit');
  assert.equal(captured.options.redirect, 'error');
});


test('automatic local connection obtains a short-lived in-memory session token', async () => {
  let captured;
  const client = createClient({
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return {
        ok: true,
        json: async () => ({ ok: true, token: '9'.repeat(48) })
      };
    }
  });
  assert.equal(client.hasToken(), false);
  const result = await client.connect();
  assert.deepEqual(result, { ok: true, connected: true });
  assert.equal(client.hasToken(), true);
  assert.equal(captured.url, 'http://127.0.0.1:4174/api/bambu/session');
  assert.equal(captured.options.method, 'GET');
  assert.equal(captured.options.headers, undefined);
  assert.equal(captured.options.credentials, 'omit');
});

test('automatic local connection rejects malformed session tokens', async () => {
  const client = createClient({
    fetchImpl: async () => ({ ok: true, json: async () => ({ ok: true, token: 'not-a-token' }) })
  });
  await assert.rejects(client.connect(), /kein gültiges Sitzungstoken/);
  assert.equal(client.hasToken(), false);
});

test('prepare returns the 3MF blob without starting a printer job', async () => {
  const model = new Blob(['stl data']);
  Object.defineProperties(model, {
    name: { value: 'test model.stl' },
    size: { value: 8 }
  });
  let captured;
  const output = new Blob(['3mf result']);
  const client = createClient({
    token: 'c'.repeat(48),
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return { ok: true, blob: async () => output };
    }
  });
  const result = await client.prepare(model);
  assert.equal(result, output);
  assert.equal(captured.url, 'http://127.0.0.1:4174/api/bambu/prepare');
  assert.equal(captured.options.headers['X-File-Name'], 'test%20model.stl');
  assert.equal(captured.options.headers['Content-Type'], 'application/octet-stream');
});

test('slice sends only validated explicit process settings to the local bridge', async () => {
  const model = new Blob(['stl data']);
  Object.defineProperties(model, { name: { value: 'part.stl' }, size: { value: 8 } });
  let captured;
  const client = createClient({
    token: 'd'.repeat(48),
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return { ok: true, blob: async () => new Blob(['3mf result']) };
    }
  });
  const settings = { layerHeight: 0.2, wallLoops: 3, infillPercent: 15, supportEnabled: true };
  await client.slice(model, settings);
  assert.equal(captured.options.headers['X-Process-Settings'], JSON.stringify(settings));
  assert.equal(captured.url, 'http://127.0.0.1:4174/api/bambu/slice');
  await assert.rejects(client.slice(model, { layerHeight: 0.205 }), /Schichthöhe/);
  await assert.rejects(client.slice(model, { printer: 'A1' }), /Ungültige Slicing-Einstellungen/);
});

test('profile discovery uses the authenticated local endpoint without uploading a model', async () => {
  let captured;
  const profiles = [{ id: 'a'.repeat(64), type: 'filament', name: 'PLA', fileName: 'pla.json' }];
  const client = createClient({
    token: 'e'.repeat(48),
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return { ok: true, json: async () => ({ ok: true, action: 'profiles', profiles }) };
    }
  });
  const result = await client.profiles();
  assert.deepEqual(result.profiles, profiles);
  assert.equal(captured.url, 'http://127.0.0.1:4174/api/bambu/profiles');
  assert.equal(captured.options.body, undefined);
  assert.equal(captured.options.headers.Authorization, 'Bearer ' + 'e'.repeat(48));
});

test('slice forwards selected profile IDs but rejects arbitrary paths', async () => {
  const model = new Blob(['stl data']);
  Object.defineProperties(model, { name: { value: 'part.stl' }, size: { value: 8 } });
  let captured;
  const client = createClient({
    token: 'f'.repeat(48),
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return { ok: true, blob: async () => new Blob(['3mf result']) };
    }
  });
  const selection = { machineId: 'a'.repeat(64), processId: 'b'.repeat(64), filamentIds: ['c'.repeat(64)] };
  await client.slice(model, { layerHeight: 0.2 }, selection);
  assert.equal(captured.options.headers['X-Profile-Selection'], JSON.stringify(selection));
  await assert.rejects(client.slice(model, {}, { machinePath: 'C:\\\\private.json' }), /Profilauswahl/);
});
