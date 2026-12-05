import http from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const HOST = '127.0.0.1';
const PORT = Number(process.env.SILMO_WEB_PORT || 4173);
const BLOCKED_ROOTS = new Set([
  '.git', '.github', 'node_modules', 'scripts', 'tests', 'docs', 'research'
]);
const BLOCKED_FILES = new Set([
  'package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock',
  '.gitignore', '.gitattributes'
]);
const MIME = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.wasm', 'application/wasm'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.ico', 'image/x-icon']
]);

export function resolvePublicPath(pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch (_) { throw new Error('Ungültiger URL-Pfad.'); }
  if (decoded.includes('\0') || decoded.includes('\\')) throw new Error('Ungültiger URL-Pfad.');
  const clean = decoded.replace(/^\/+/, '') || 'index.html';
  const segments = clean.split('/');
  if (segments.some(segment => segment.startsWith('.'))) throw new Error('Versteckte Projektdateien werden nicht ausgeliefert.');
  if (segments.some(segment => !segment || segment === '.' || segment === '..')) {
    throw new Error('Ungültiger URL-Pfad.');
  }
  if (BLOCKED_ROOTS.has(segments[0]) || BLOCKED_FILES.has(segments[0])) {
    throw new Error('Diese Projektdatei wird nicht über den lokalen App-Server ausgeliefert.');
  }
  const candidate = resolve(ROOT, clean);
  const rel = relative(ROOT, candidate);
  if (!rel || rel.startsWith('..' + sep) || rel === '..') throw new Error('Ungültiger URL-Pfad.');
  return candidate;
}

export function createWebServer() {
  return http.createServer(async (request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { allow: 'GET, HEAD', 'cache-control': 'no-store' });
      return response.end();
    }
    let pathname;
    try {
      const url = new URL(request.url || '/', 'http://127.0.0.1');
      if (url.search || url.hash) pathname = url.pathname;
      else pathname = url.pathname;
      const candidate = resolvePublicPath(pathname);
      const actual = await realpath(candidate);
      const relativeActual = relative(ROOT, actual);
      if (!relativeActual || relativeActual.startsWith('..' + sep) || relativeActual === '..') {
        throw new Error('Datei liegt ausserhalb des SILMO-Projektordners.');
      }
      const info = await stat(actual);
      if (!info.isFile()) throw new Error('Nur einzelne App-Dateien können geladen werden.');
      const headers = {
        'content-type': MIME.get(extname(actual).toLowerCase()) || 'application/octet-stream',
        'content-length': info.size,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer'
      };
      response.writeHead(200, headers);
      if (request.method === 'HEAD') return response.end();
      const stream = createReadStream(actual);
      stream.on('error', () => response.destroy());
      stream.pipe(response);
    } catch (error) {
      const status = /ENOENT/.test(String(error?.code || '')) ? 404 : 403;
      const body = Buffer.from(String(error?.message || 'Datei nicht verfügbar.'));
      response.writeHead(status, {
        'content-type': 'text/plain; charset=utf-8',
        'content-length': body.length,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff'
      });
      response.end(body);
    }
  });
}

async function main() {
  const server = createWebServer();
  server.listen(PORT, HOST, () => {
    process.stdout.write('SILMO lokal erreichbar: http://' + HOST + ':' + PORT + '/\\n');
    process.stdout.write('Der Server ist nur auf diesem Laptop erreichbar. Beenden mit Ctrl+C.\\n');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => {
    process.stderr.write(String(error?.message || error) + '\\n');
    process.exitCode = 1;
  });
}
