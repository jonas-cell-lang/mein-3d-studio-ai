import http from 'node:http';
import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const ADAPTER = join(ROOT, 'scripts', 'bambu-studio-bridge.ps1');
const PORT = Number(process.env.SILMO_BAMBU_PORT || 4174);
const HOST = '127.0.0.1';
const MAX_UPLOAD = 64 * 1024 * 1024;
const MAX_RUNTIME_MS = 5 * 60 * 1000;
const ALLOWED_ORIGINS = new Set([
  'http://localhost:4173',
  'http://127.0.0.1:4173'
]);

export function isAllowedOrigin(origin) {
  return typeof origin === 'string' && ALLOWED_ORIGINS.has(origin);
}

export function safeModelFilename(value) {
  if (typeof value !== 'string' || value.length > 180) throw new Error('Ungültiger Dateiname.');
  const name = basename(value);
  if (name !== value || name.includes('..') || !/^[a-zA-Z0-9][a-zA-Z0-9._ -]*\.(stl|3mf)$/i.test(name)) {
    throw new Error('Erlaubt sind nur einfache STL- oder 3MF-Dateinamen.');
  }
  return name;
}

export function validateBridgeProcessSettings(value) {
  if (value === undefined || value === null || value === '') return Object.freeze({});
  let input;
  try { input = typeof value === 'string' ? JSON.parse(value) : value; }
  catch { throw new Error('Druckeinstellungen sind kein gültiges JSON.'); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Druckeinstellungen müssen ein Objekt sein.');
  const allowed = new Set(['layerHeight', 'wallLoops', 'infillPercent', 'supportEnabled']);
  for (const key of Object.keys(input)) if (!allowed.has(key)) throw new Error('Nicht unterstützte Druckeinstellung: ' + key);
  const out = {};
  if ('layerHeight' in input) {
    const n = input.layerHeight;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0.04 || n > 0.4 || Math.abs(n / 0.01 - Math.round(n / 0.01)) > 1e-8) throw new Error('Ungültige Schichthöhe.');
    out.layerHeight = n;
  }
  if ('wallLoops' in input) {
    const n = input.wallLoops;
    if (!Number.isInteger(n) || n < 1 || n > 10) throw new Error('Ungültige Wandlinien.');
    out.wallLoops = n;
  }
  if ('infillPercent' in input) {
    const n = input.infillPercent;
    if (!Number.isInteger(n) || n < 0 || n > 100) throw new Error('Ungültige Fülldichte.');
    out.infillPercent = n;
  }
  if ('supportEnabled' in input) {
    if (typeof input.supportEnabled !== 'boolean') throw new Error('Ungültige Stützstrukturen.');
    out.supportEnabled = input.supportEnabled;
  }
  return Object.freeze(out);
}

export function validateBridgeProfileSelection(value) {
  if (value === undefined || value === null || value === '') return Object.freeze({});
  let input;
  try { input = typeof value === 'string' ? JSON.parse(value) : value; }
  catch { throw new Error('Profil-Auswahl ist kein gültiges JSON.'); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Profil-Auswahl muss ein Objekt sein.');
  const allowed = new Set(['machineId', 'processId', 'filamentIds']);
  for (const key of Object.keys(input)) if (!allowed.has(key)) throw new Error('Unbekannte Profil-Auswahl: ' + key);
  const out = {};
  for (const key of ['machineId', 'processId']) {
    if (input[key] !== undefined && input[key] !== null && input[key] !== '') {
      if (typeof input[key] !== 'string' || !/^[a-f0-9]{64}$/i.test(input[key])) throw new Error('Ungültige Profil-ID.');
      out[key] = input[key].toLowerCase();
    }
  }
  if (input.filamentIds !== undefined) {
    if (!Array.isArray(input.filamentIds) || input.filamentIds.length > 8 || input.filamentIds.some(id => typeof id !== 'string' || !/^[a-f0-9]{64}$/i.test(id))) throw new Error('Ungültige Filamentprofil-Auswahl.');
    out.filamentIds = [...new Set(input.filamentIds.map(id => id.toLowerCase()))];
  }
  return Object.freeze(out);
}
export function tokenMatches(received, expected) {
  if (typeof received !== 'string' || typeof expected !== 'string') return false;
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function sendJson(response, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  response.end(body);
}

function runPowerShell(action, inputFile, outputFile, processSettings = {}, profileSelection = {}) {
  return new Promise((resolvePromise, reject) => {
    const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', ADAPTER, '-Action', action];
    if (inputFile) args.push('-InputFile', inputFile);
    if (outputFile) args.push('-OutputFile', outputFile);
    if (action === 'Slice' && Object.keys(processSettings).length) args.push('-ProcessSettingsJson', JSON.stringify(processSettings));
    if (action === 'Slice' && Object.keys(profileSelection).length) args.push('-ProfileSelectionJson', JSON.stringify(profileSelection));
    const child = spawn('powershell.exe', args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolvePromise(result);
    };
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => { stdout = (stdout + chunk).slice(-20000); });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-20000); });
    child.on('error', error => finish(error));
    child.on('close', code => code === 0
      ? finish(null, { stdout: stdout.trim(), stderr: stderr.trim() })
      : finish(new Error((stderr || stdout || 'Bambu Studio ist mit einem Fehler abgebrochen.').trim())));
    const timer = setTimeout(() => {
      child.kill();
      finish(new Error('Zeitlimit für Bambu Studio überschritten.'));
    }, MAX_RUNTIME_MS);
  });
}

async function readRequestBody(request, destination) {
  let total = 0;
  const chunks = [];
  for await (const chunk of request) {
    total += chunk.length;
    if (total > MAX_UPLOAD) throw new Error('Datei ist grösser als das lokale Limit von 64 MB.');
    chunks.push(chunk);
  }
  if (!total) throw new Error('Die hochgeladene Modelldatei ist leer.');
  await writeFile(destination, Buffer.concat(chunks), { flag: 'wx' });
}

export function createServer({ token, platform = process.platform } = {}) {
  if (!token) throw new Error('Ein lokales Zugriffstoken ist erforderlich.');
  return http.createServer(async (request, response) => {
    const origin = request.headers.origin;
    if (!isAllowedOrigin(origin)) return sendJson(response, 403, { error: 'Nicht erlaubter SILMO-Ursprung.' });
    response.setHeader('access-control-allow-origin', origin);
    response.setHeader('vary', 'Origin');
    response.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    response.setHeader('access-control-allow-headers', 'Authorization, Content-Type, X-File-Name, X-Process-Settings, X-Profile-Selection');
    if (request.method === 'OPTIONS') {
      response.writeHead(204, { 'cache-control': 'no-store' });
      return response.end();
    }
    if (request.method === 'GET' && request.url === '/health') {
      return sendJson(response, 200, { ok: true, service: 'SILMO local Bambu bridge', platform });
    }
    if (request.method === 'GET' && request.url === '/api/bambu/session') {
      return sendJson(response, 200, { ok: true, token });
    }
    if (request.method !== 'POST' || !request.url?.startsWith('/api/bambu/')) {
      return sendJson(response, 404, { error: 'Unbekannter lokaler Endpunkt.' });
    }
    const suppliedToken = (request.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!tokenMatches(suppliedToken, token)) return sendJson(response, 401, { error: 'Lokales Zugriffstoken fehlt oder ist ungültig.' });
    if (platform !== 'win32') return sendJson(response, 501, { error: 'Die Bambu-Desktop-Brücke benötigt derzeit Windows.' });

    const action = request.url.slice('/api/bambu/'.length);
    if (!['detect', 'profiles', 'open', 'info', 'prepare', 'slice'].includes(action)) {
      return sendJson(response, 400, { error: 'Diese Bambu-Aktion ist nicht freigegeben.' });
    }
    let tempDirectory;
    let preserveTempForOpen = false;
    try {
      if (action === 'detect') {
        const result = await runPowerShell('Detect');
        return sendJson(response, 200, { ok: true, action, details: result.stdout });
      }
      if (action === 'profiles') {
        const result = await runPowerShell('Profiles');
        let profiles;
        try { profiles = result.stdout ? JSON.parse(result.stdout) : []; }
        catch { throw new Error('Bambu Studio hat keine lesbare Profilliste zurückgegeben.'); }
        if (!Array.isArray(profiles)) profiles = [profiles];
        return sendJson(response, 200, { ok: true, action, profiles: profiles.map(({ path: _path, ...profile }) => profile) });
      }
      const filename = safeModelFilename(decodeURIComponent(request.headers['x-file-name'] || ''));
      const extension = extname(filename).toLowerCase();
      tempDirectory = await mkdtemp(join(tmpdir(), 'silmo-bambu-'));
      const inputFile = join(tempDirectory, filename);
      await readRequestBody(request, inputFile);
      const processSettings = action === 'slice' ? validateBridgeProcessSettings(request.headers['x-process-settings']) : validateBridgeProcessSettings({});
      const profileSelection = action === 'slice' ? validateBridgeProfileSelection(request.headers['x-profile-selection']) : validateBridgeProfileSelection({});
      const outputFile = action === 'prepare' || action === 'slice'
        ? join(tempDirectory, 'silmo-' + action + '.3mf') : null;
      const result = await runPowerShell(action[0].toUpperCase() + action.slice(1), inputFile, outputFile, processSettings, profileSelection);
      if (action === 'open') preserveTempForOpen = true;
      if (outputFile) {
        const outputStat = await stat(outputFile);
        if (!outputStat.isFile() || outputStat.size === 0 || outputStat.size > MAX_UPLOAD * 2) {
          throw new Error('Bambu Studio hat keine gültige 3MF-Ausgabedatei erstellt.');
        }
        const output = await readFile(outputFile);
        response.writeHead(200, {
          'content-type': 'model/3mf',
          'content-length': output.length,
          'content-disposition': 'attachment; filename="silmo-' + action + '.3mf"',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff'
        });
        return response.end(output);
      }
      return sendJson(response, 200, {
        ok: true, action, filename,
        details: action === 'info' ? result.stdout : 'Datei wurde an Bambu Studio übergeben.'
      });
    } catch (error) {
      if (!response.headersSent) sendJson(response, 400, { error: String(error?.message || error) });
      else response.destroy();
    } finally {
      if (tempDirectory && preserveTempForOpen) {
        // Bambu Studio startet das Öffnen asynchron. Die Datei muss danach
        // noch verfügbar bleiben, bis die GUI sie eingelesen hat.
        const cleanup = setTimeout(() => {
          rm(tempDirectory, { recursive: true, force: true }).catch(() => {});
        }, 10 * 60 * 1000);
        cleanup.unref();
      } else if (tempDirectory) {
        await rm(tempDirectory, { recursive: true, force: true }).catch(() => {});
      }
    }
  });
}

async function main() {
  if (process.platform !== 'win32') {
    throw new Error('Diese erste Bambu-Brücke ist für Windows vorgesehen.');
  }
  const token = randomBytes(24).toString('hex');
  const server = createServer({ token });
  server.listen(PORT, HOST, () => {
    process.stdout.write([
      'SILMO Bambu-Brücke läuft nur lokal auf diesem Laptop.',
      'Adresse: http://' + HOST + ':' + PORT,
      'SILMO erhält sein lokales Zugriffstoken automatisch über den geschützten lokalen Ursprung.',
      'Erlaubter SILMO-Ursprung: http://localhost:4173 oder http://127.0.0.1:4173',
      'Beenden mit Ctrl+C. Es werden keine Druckaufträge gestartet.'
    ].join('\n') + '\n');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => {
    process.stderr.write(String(error?.message || error) + '\n');
    process.exitCode = 1;
  });
}
