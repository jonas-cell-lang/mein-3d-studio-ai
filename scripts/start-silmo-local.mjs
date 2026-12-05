import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

if (process.platform !== 'win32') {
  process.stderr.write('Die kombinierte Bambu-Studio-Steuerung benötigt derzeit Windows.\n');
  process.exitCode = 1;
} else {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const scripts = ['silmo-web-server.mjs', 'bambu-local-service.mjs'];
  const children = [];
  let stopping = false;

  function stopAll(code = 0) {
    if (stopping) return;
    stopping = true;
    for (const child of children) {
      if (child.exitCode === null && !child.killed) child.kill();
    }
    process.exitCode = code;
  }

  for (const script of scripts) {
    const child = spawn(process.execPath, [resolve(root, 'scripts', script)], {
      cwd: root,
      stdio: 'inherit',
      windowsHide: true
    });
    children.push(child);
    child.once('error', error => {
      process.stderr.write('Lokaler SILMO-Dienst konnte nicht gestartet werden: ' + error.message + '\n');
      stopAll(1);
    });
    child.once('exit', (code, signal) => {
      if (!stopping) {
        process.stderr.write(script + ' wurde beendet' + (signal ? ' (' + signal + ')' : '') + '.\n');
        stopAll(code || 0);
      }
    });
  }

  process.once('SIGINT', () => stopAll(0));
  process.once('SIGTERM', () => stopAll(0));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  // Der Einstieg wird absichtlich über den Prozessstart ausgeführt.
}
