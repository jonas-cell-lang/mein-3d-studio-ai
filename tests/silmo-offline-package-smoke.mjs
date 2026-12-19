import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--use-gl=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', error => errors.push(error.stack || error.message));
await page.route('https://**/*', route => route.abort());

try {
  const response = await page.goto('http://127.0.0.1:4174/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Offline-Paket liefert die Startseite nicht aus');
  await page.waitForSelector('#viewport canvas', { timeout: 20000 });
  assert.match(await page.title(), /v95/, 'Build-Kennung fehlt im Offline-Paket');

  const assets = await page.evaluate(async () => {
    const paths = [
      './vendor/three/three.min.js',
      './vendor/three/STLLoader.js',
      './vendor/three/STLExporter.js',
      './vendor/occt/silmo-occt-worker.js',
      './src/component-instances.js'
    ];
    const results = await Promise.all(paths.map(async path => {
      const response = await fetch(path);
      return { path, status: response.status, bytes: Number(response.headers.get('content-length') || 0) };
    }));
    const scripts = [...document.querySelectorAll('script[src]')].map(script => script.src);
    return { results, scripts };
  });
  assert.ok(assets.results.every(asset => asset.status === 200),
    'Mindestens eine 3D-Laufzeitdatei fehlt im Offline-Paket: ' + JSON.stringify(assets.results));
  assert.ok(!assets.scripts.some(path => /bambu/i.test(path)),
    'SILMO Offline-Paket bindet unerwartet Bambu-Code ein');

  const kernel = await page.evaluate(async () => {
    const client = window.SILMOOCCTClient.createClient();
    let shapeId = null;
    try {
      await client.initialize();
      const created = await client.createBox(20, 20, 20);
      shapeId = created.shapeId;
      const measuredVolume = await client.getVolume(shapeId);
      const inspection = await client.inspectShape(shapeId);
      return {
        createdVolume: created.volumeMM3,
        measuredVolume,
        inspectedVolume: inspection.volumeMM3,
        bounds: inspection.boundingBoxMM.size,
        faceCount: inspection.topology.face,
        edgeCount: inspection.topology.edge
      };
    } finally {
      if (shapeId) await client.releaseShape(shapeId).catch(() => {});
      await client.dispose();
    }
  });
  assert.ok(Math.abs(kernel.createdVolume - 8000) < 1e-7 &&
    Math.abs(kernel.measuredVolume - 8000) < 1e-7 &&
    Math.abs(kernel.inspectedVolume - 8000) < 1e-7,
    'OCCT-WASM erzeugt im Offline-Paket kein korrektes 20-mm-Würfelvolumen: ' + JSON.stringify(kernel));
  assert.deepEqual(kernel.bounds.map(value => Math.round(value * 1000) / 1000), [20, 20, 20],
    'OCCT-WASM liefert falsche Würfelabmessungen: ' + JSON.stringify(kernel));
  assert.equal(kernel.faceCount, 6, 'OCCT-WASM liefert nicht sechs Würfelflächen');
  assert.equal(kernel.edgeCount, 12, 'OCCT-WASM liefert nicht zwölf Würfelkanten');

  const protectedPaths = await page.evaluate(async () => {
    const paths = ['/scripts/silmo-local.py', '/.git/config'];
    return Promise.all(paths.map(async path => ({ path, status: (await fetch(path)).status })));
  });
  assert.ok(protectedPaths.every(item => item.status === 403),
    'Offline-Server liefert geschützte Dateien aus: ' + JSON.stringify(protectedPaths));
  assert.deepEqual(errors, [], 'Offline-Paket erzeugt Browserfehler: ' + errors.join(' | '));

  console.log('SILMO_OFFLINE_PACKAGE_SMOKE_OK', JSON.stringify({ assets: assets.results, kernel, protectedPaths }));
} finally {
  await browser.close();
}
