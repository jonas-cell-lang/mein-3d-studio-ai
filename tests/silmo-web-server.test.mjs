import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebServer, resolvePublicPath } from '../scripts/silmo-web-server.mjs';

test('local app server serves only public SILMO assets', () => {
  assert.match(resolvePublicPath('/index.html'), /index\\.html$/);
  assert.throws(() => resolvePublicPath('/scripts/bambu-local-service.mjs'), /nicht über den lokalen App-Server/);
  assert.throws(() => resolvePublicPath('/tests/io-boundaries.test.cjs'), /nicht über den lokalen App-Server/);
  assert.throws(() => resolvePublicPath('/package.json'), /nicht über den lokalen App-Server/);
  assert.throws(() => resolvePublicPath('/%2e%2e/package.json'));
  assert.throws(() => resolvePublicPath('/src%5csecret.js'));
  assert.throws(() => resolvePublicPath('/bad%00name.js'));
});

test('local app server binds to loopback and serves the app without exposing scripts', async () => {
  const server = createWebServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  try {
    const base = 'http://127.0.0.1:' + address.port;
    const home = await fetch(base + '/');
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type'), /text\\/html/);
    assert.match(await home.text(), /SILMO/);
    const privateFile = await fetch(base + '/scripts/bambu-local-service.mjs');
    assert.equal(privateFile.status, 403);
    const method = await fetch(base + '/', { method: 'PUT' });
    assert.equal(method.status, 405);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
