import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedOrigin, safeModelFilename, tokenMatches, createServer } from '../scripts/bambu-local-service.mjs';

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
