import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createWebServer } from './silmo-web-server.mjs';

const PORT = Number(process.env.SILMO_WEB_PORT || 4173);
const server = createWebServer();

server.listen(PORT, '127.0.0.1', () => {
  process.stdout.write('SILMO – lokaler CAD-Arbeitsplatz\n');
  process.stdout.write('Weboberfläche: http://127.0.0.1:' + PORT + '/\n');
  process.stdout.write('Nur lokaler Zugriff. Keine Bambu- oder Druckerbrücke.\n');
  process.stdout.write('Beenden mit Ctrl+C.\n');
});

function stop() {
  server.close(() => { process.exitCode = 0; });
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
