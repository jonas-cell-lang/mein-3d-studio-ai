import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isAllowedOrigin, safeModelFilename, tokenMatches, createServer, validateBridgeProcessSettings, validateBridgeProfileSelection } from '../scripts/bambu-local-service.mjs';

test('local bridge only accepts the exact local SILMO origins', () => {
  assert.equal(isAllowedOrigin('http://localhost:4173'), true);
  assert.equal(isAllowedOrigin('http://127.0.0.1:4173'), true);
  assert.equal(isAllowedOrigin('https://localhost:4173'), false);
  assert.equal(isAllowedOrigin('http://localhost.evil.test:4173'), false);
  assert.equal(isAllowedOrigin(undefined), false);
});

test('uploaded model names are restricted to plain STL and 3MF filenames', () => {
  assert.equal(safeModelFilename('part.stl'), 'part.stl');
  assert.equal(safeModelFilename('model final.3mf'), 'model final.3mf');
  for (const value of ['../secret.stl', 'C:\\secret.stl', 'file.obj', '.hidden.stl', 'x;rm.3mf']) {
    assert.throws(() => safeModelFilename(value));
  }
});

test('local access token comparison rejects missing and mismatched tokens', () => {
  assert.equal(tokenMatches('abc123', 'abc123'), true);
  assert.equal(tokenMatches('abc124', 'abc123'), false);
  assert.equal(tokenMatches('', 'abc123'), false);
  assert.equal(tokenMatches(undefined, 'abc123'), false);
});

test('bridge binds its server only when explicitly started by the local user', () => {
  assert.throws(() => createServer(), /Zugriffstoken/);
});

test('HTTP service rejects foreign origins and requests without the local token', async () => {
  const server = createServer({ token: 'test-local-token', platform: 'win32' });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const base = `http://127.0.0.1:${address.port}`;
  try {
    const health = await fetch(base + '/health', {
      headers: { Origin: 'http://localhost:4173' }
    });
    assert.equal(health.status, 200);
    const session = await fetch(base + '/api/bambu/session', {
      headers: { Origin: 'http://localhost:4173' }
    });
    assert.equal(session.status, 200);
    assert.deepEqual(await session.json(), { ok: true, token: 'test-local-token' });
    const foreignSession = await fetch(base + '/api/bambu/session', {
      headers: { Origin: 'https://attacker.example' }
    });
    assert.equal(foreignSession.status, 403);
    const foreign = await fetch(base + '/api/bambu/detect', {
      method: 'POST', headers: { Origin: 'https://attacker.example' }
    });
    assert.equal(foreign.status, 403);
    const missingToken = await fetch(base + '/api/bambu/detect', {
      method: 'POST', headers: { Origin: 'http://localhost:4173' }
    });
    assert.equal(missingToken.status, 401);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test('open action retains its temporary model until the desktop app can read it', () => {
  const source = readFileSync(new URL('../scripts/bambu-local-service.mjs', import.meta.url), 'utf8');
  assert.match(source, /if \(action === 'open'\) preserveTempForOpen = true/);
  assert.match(source, /10 \* 60 \* 1000/);
  assert.match(source, /else if \(tempDirectory\)[\s\S]*?await rm\(tempDirectory/);
});

test('local bridge validates slicing settings and rejects unsafe or unknown values', () => {
  assert.deepEqual(validateBridgeProcessSettings(JSON.stringify({
    layerHeight: 0.2, wallLoops: 3, infillPercent: 15, supportEnabled: false
  })), { layerHeight: 0.2, wallLoops: 3, infillPercent: 15, supportEnabled: false });
  assert.deepEqual(validateBridgeProcessSettings(undefined), {});
  for (const value of [
    '{"printer":"A1"}',
    '{"layerHeight":0.205}',
    '{"layerHeight":0.5}',
    '{"wallLoops":0}',
    '{"infillPercent":101}',
    '{"supportEnabled":"yes"}',
    'not-json',
    '[]'
  ]) assert.throws(() => validateBridgeProcessSettings(value));
});

test('local bridge validates selected Bambu profile identifiers without accepting paths', () => {
  const id = 'a'.repeat(64);
  assert.deepEqual(validateBridgeProfileSelection(JSON.stringify({
    machineId: id, processId: 'b'.repeat(64), filamentIds: ['c'.repeat(64)]
  })), { machineId: id, processId: 'b'.repeat(64), filamentIds: ['c'.repeat(64)] });
  assert.deepEqual(validateBridgeProfileSelection(undefined), {});
  for (const value of [
    '{"machineId":"C:\\\\temp\\\\profile.json"}',
    '{"machinePath":"C:\\\\temp\\\\profile.json"}',
    '{"filamentIds":["bad"]}',
    '{"filamentIds":["' + 'd'.repeat(64) + '","' + 'e'.repeat(64) + '","' + 'f'.repeat(64) + '","' + '1'.repeat(64) + '","' + '2'.repeat(64) + '","' + '3'.repeat(64) + '","' + '4'.repeat(64) + '","' + '5'.repeat(64) + '","' + '6'.repeat(64) + '"]}'
  ]) assert.throws(() => validateBridgeProfileSelection(value));
});

test('profile endpoint exposes identifiers and labels, never local filesystem paths', () => {
  const source = readFileSync(new URL('../scripts/bambu-local-service.mjs', import.meta.url), 'utf8');
  assert.match(source, /if \(action === 'profiles'\)/);
  assert.match(source, /profiles\.map\(\(\{ path: _path, \.\.\.profile \}\) => profile\)/);
  assert.match(source, /X-Profile-Selection/);
  assert.match(source, /validateBridgeProfileSelection/);
});
