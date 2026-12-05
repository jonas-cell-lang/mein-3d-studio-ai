# SILMO lokal starten

SILMO wird lokal als CAD-Anwendung gestartet. Der lokale Server verwendet ausschliesslich die Python-Standardbibliothek und benötigt keine zusätzlichen Python-Pakete.

## Windows – Start

1. Den SILMO-Projektordner entpacken.
2. `start-silmo-local.cmd` doppelklicken.
3. Im Browser `http://127.0.0.1:4173/` öffnen.
4. Das schwarze Startfenster geöffnet lassen. Mit `Ctrl+C` kann SILMO beendet werden.

Der Server ist nur an `127.0.0.1` gebunden und stellt keine Bambu- oder Drucker-Verbindung bereit.

## Wichtiger Unterschied: Server und 3D-Laufzeit

Der Python-Server stellt die Dateien bereit. Er installiert oder erstellt nicht automatisch die 3D-Laufzeit.

Für die vollständige 3D-Ansicht müssen diese Dateien vorhanden sein:

- `vendor/three/three.min.js`
- `vendor/three/STLLoader.js`
- `vendor/three/STLExporter.js`
- `vendor/occt/silmo-occt-worker.js`
- `vendor/occt/occt-wasm.wasm`

Fehlen Dateien, zeigt das Startfenster eine Warnung. Die Oberfläche kann trotzdem geöffnet werden; 3D-Ansicht und OCCT-Kern sind dann aber nicht vollständig funktionsfähig.

## Laufzeit einmalig erstellen

Die Laufzeitdateien werden aus den festgelegten kostenlosen Open-Source-Abhängigkeiten erzeugt. Dafür werden Node.js 22 oder neuer und eine Internetverbindung für die Paketinstallation benötigt:

```sh
npm ci
npm install --prefix research/geometry-kernel-prototype --no-audit --no-fund
npm run build:worker --prefix research/geometry-kernel-prototype
npm run prepare:runtime
```

Danach kann SILMO jederzeit wieder mit `start-silmo-local.cmd` gestartet werden. Für den normalen Start ist Node.js nicht erforderlich.

## Sicherheit und Grenzen

- Der lokale Server ist ausschliesslich auf diesem Laptop erreichbar.
- Versteckte Dateien, Git-Metadaten, Entwicklungsordner und Skripte werden nicht über die Weboberfläche ausgeliefert.
- Der Server startet keine Druckaufträge und kommuniziert nicht mit Bambu Studio.
- Die Einrichtung und Nutzung verursacht keine Lizenzkosten; für den Runtime-Build ist lediglich ein einmaliger Download der festgelegten Pakete nötig.
