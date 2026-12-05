# SILMO ↔ Bambu Studio: lokale, kostenlose Verbindung

## Ziel
SILMO soll Modelle an die bereits installierte Bambu-Studio-Anwendung übergeben und deren offizielle lokale Kommandozeilenfunktionen nutzen. Der Aufbau verwendet die bereits benötigte Node.js-Laufzeit und die Windows-Bordmittel; es wird kein zusätzlicher kostenpflichtiger Dienst benötigt.

## Lokale Verbindung
`scripts/bambu-local-service.mjs` ist ein kleiner HTTP-Dienst auf Basis der bereits benötigten Node.js-Laufzeit.

- Bindet ausschliesslich an `127.0.0.1`, nicht an WLAN oder Internet.
- Erzeugt bei jedem Start ein neues zufälliges Zugriffstoken. SILMO erhält es automatisch über einen nur für die exakt erlaubten lokalen Ursprünge freigegebenen Sitzungs-Endpunkt; es muss nicht mehr aus dem Terminal kopiert werden.
- Akzeptiert nur exakt erlaubte SILMO-Ursprünge auf Port 4173.
- Health-Check und Sitzungsaufbau sind auf die erlaubten lokalen Ursprünge begrenzt; alle Datei- und Bambu-Aktionen verlangen das zufällige Sitzungstoken.
- Nimmt STL/3MF als Binärdaten entgegen, begrenzt Dateinamen und Dateigrösse und verarbeitet die Datei in einem temporären Ordner.
- Prepare/Slice geben die erzeugte 3MF-Datei zurück. Temporäre Dateien werden danach entfernt.
- Der lokale Dienst startet keine Druckaufträge und öffnet keine Drucker-Netzwerkverbindung.

### Start unter Windows

Im SILMO-Projektordner kann die Datei `start-silmo-local.cmd` doppelt angeklickt werden. Alternativ in PowerShell:

```powershell
npm run start:local
```

Die CMD-Datei verwendet nur die vorhandene Node.js-/npm-Installation und die lokalen Projektdateien. Die beiden lokalen Dienste benötigen keine zusätzliche npm-Installation; es wird nichts heruntergeladen.

Der Startbefehl startet beide Dienste gemeinsam:
- SILMO-Weboberfläche unter `http://127.0.0.1:4173/`
- Bambu-Brücke unter `http://127.0.0.1:4174/`

Das Terminal offen lassen, solange die Verbindung gebraucht wird. Das Sitzungstoken wird nicht ausgegeben oder in Dateien gespeichert; SILMO bezieht es automatisch über den lokalen Sitzungs-Endpunkt. Beenden mit Ctrl+C. Beide Dienste binden ausschliesslich an Loopback und sind nicht über WLAN oder Internet erreichbar.

### Schnell-Diagnose vor dem ersten Start

Mit dem bereits vorhandenen PowerShell-/Node-Aufbau kann die lokale Umgebung ohne zusätzliche Installation geprüft werden:

```powershell
npm run check:bambu
```

Die Diagnose prüft Windows/PowerShell, Node.js/npm, die SILMO-Dateien, den Bambu-Adapter, die automatische Suche nach der Bambu-Studio-EXE, die lokalen Ports 4173/4174 und vorhandene Benutzerprofile. Sie liest nur; sie ändert keine Profile, startet Bambu Studio nicht und löst keinen Druck aus. Ein belegter Port kann normal sein, wenn SILMO bereits läuft.

Falls Bambu Studio installiert ist, aber nicht automatisch gefunden wird, kann die Diagnose direkt mit dem EXE-Pfad aufgerufen werden:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/check-bambu-setup.ps1 -BambuStudioPath "C:\\Pfad\\zu\\BambuStudio.exe"
```

### API-Aktionen
- `GET /health`: lokalen Dienst ohne Modell-Upload prüfen.
- `GET /api/bambu/session`: kurzlebiges Sitzungstoken nur an einen exakt erlaubten SILMO-Ursprung ausgeben.
- `POST /api/bambu/detect`: installierte Bambu-Studio-Anwendung erkennen.
- `POST /api/bambu/open`: hochgeladene STL/3MF-Datei in Bambu Studio öffnen.
- `POST /api/bambu/info`: Modellinformationen abfragen.
- `POST /api/bambu/prepare`: vorbereitete 3MF-Datei zurückgeben.
- `POST /api/bambu/slice`: geslicte 3MF-Datei zurückgeben.

Für Dateiaktionen wird der Dateiinhalt als Request-Body übertragen; der Dateiname steht in `X-File-Name`, das Token in `Authorization: Bearer ...`. Die SILMO-Oberfläche enthält jetzt ein lokales Bambu-Studio-Bedienfeld. Es exportiert das gesamte aktuelle SILMO-Modell als STL direkt in den Arbeitsspeicher und übergibt es an die lokale Brücke. Es ist kein manueller STL-Export und erneuter Dateiimport nötig.

## SILMO-Browser-Client

`src/bambu-studio.js` ist in `index.html` eingebunden und stellt der SILMO-Oberfläche einen lokalen Client zur Verfügung:

- Standardadresse ausschliesslich `http://127.0.0.1:4174` oder `http://localhost:4174`.
- Token wird nur im Arbeitsspeicher gehalten und beim Schliessen/Neuladen der Seite verworfen.
- Unterstützte Client-Aufrufe: `health()`, `connect()`, `detect()`, `open(file)`, `info(file)`, `prepare(file)`, `slice(file, processSettings)`.
- STL/3MF-Uploads werden vor dem Senden auf Dateityp, Dateiname und 64-MB-Grenze geprüft.
- Zugangsdaten werden nicht in Local Storage, Cookies oder Projektdateien geschrieben.
- Die Client-Bibliothek ist eingebunden; das Bedienfeld bietet Verbindung prüfen, in Bambu öffnen, Modell prüfen, ausrichten/anordnen und slicen.
- Die Schaltfläche «Lokalen Dienst prüfen» fragt zuerst den Health-Endpunkt ab und benötigt kein Token. Die anderen Aktionen bauen bei Bedarf automatisch eine lokale Sitzung auf; manuelles Token-Eingeben bleibt nur als optionale Ausweichmöglichkeit. Das Token bleibt ausschliesslich im Arbeitsspeicher und wird beim Neuladen verworfen.
- Für Prepare/Slice wird die zurückgegebene 3MF-Datei bereitgestellt; sie muss in Bambu Studio kontrolliert werden.
- Die Profilsuche liest vorhandene Benutzerprofile aus `%APPDATA%\\BambuStudio\\user` und `%APPDATA%\\BambuStudioBeta\\user` nur lesend aus. Sie listet Profiltyp, Anzeigename und Dateiname auf; sie ändert oder importiert keine Profile. Die tatsächlichen Speicherorte können je nach Bambu-Studio-Version und Konfiguration abweichen. Die Bedienoberfläche bietet getrennte Auswahlfelder für Drucker-, Prozess- und Filamentprofile. Beim Slicen werden ausschliesslich ausgewählte Profil-IDs an den lokalen Dienst übergeben; der PowerShell-Adapter löst diese IDs erneut gegen den aktuellen lokalen Katalog auf und übergibt die gefundenen Dateien mit `--load-settings` und `--load-filaments`. Dateipfade werden nicht vom Browser akzeptiert. Die CLI-Optionen sind in der offiziellen Bambu-Studio-Dokumentation beschrieben: https://github.com/bambulab/BambuStudio/wiki/Command-Line-Usage.
- Das Bedienfeld enthält explizite Slicing-Felder für Schichthöhe (0,04–0,40 mm in 0,01-mm-Schritten), Wandlinien (1–10), Fülldichte (0–100 %) und Stützstrukturen (EIN/AUS). Diese Werte werden nur beim Slicing übergeben; es werden keine Drucker- oder Filamentprofile erfunden oder automatisch ausgewählt.
- Der Browser-Client und der lokale Dienst validieren die Werte; der PowerShell-Adapter prüft sie erneut und übersetzt sie in `--layer_height`, `--wall_loops`, `--sparse_infill_density` und `--enable_support`. Die konkrete Kompatibilität muss mit der installierten Bambu-Studio-Version geprüft werden.
- Der Profilkatalog liest zusätzlich `compatible_printers`, `compatible_printers_condition` und `inherits` aus. SILMO vergleicht eindeutige Druckernamen und blockiert eine Auswahl, wenn eine explizite Kompatibilitätsliste den gewählten Drucker ausschliesst. Bei vererbten Profilen oder Bedingungsausdrücken meldet SILMO «nicht vollständig prüfbar», statt die Kompatibilität zu behaupten. Die offizielle CLI-Dokumentation verlangt vollständige Konfigurationsdateien; die aktuelle Brücke löst Vererbung noch nicht selbst auf. Deshalb muss das Slicing-Ergebnis in Bambu Studio kontrolliert werden.

## PowerShell-Adapter
`scripts/bambu-studio-bridge.ps1` verwendet die bereits installierte Bambu-Studio-EXE und benötigt keine zusätzliche Softwareinstallation.

Aktionen:
- Detect: findet die installierte EXE.
- Open: übergibt eine STL- oder 3MF-Datei an die grafische Anwendung.
- Info: fordert Modellinformationen über die CLI an.
- Prepare: fordert automatische Orientierung und Anordnung an und exportiert eine neue 3MF-Datei.
- Slice: fordert das Slicing an und exportiert das Ergebnis als 3MF.

Die verwendeten CLI-Optionen `--orient`, `--arrange 1`, `--slice 0`, `--export-3mf` und `--debug 2` sind in der offiziellen Bambu-Studio-Dokumentation beschrieben: https://github.com/bambulab/BambuStudio/wiki/Command-Line-Usage. Die tatsächliche Ausführung muss trotzdem mit der installierten Version auf dem Windows-Laptop geprüft werden.

## Grenzen und Sicherheit
- Die lokale Brücke ist aktuell Windows-spezifisch.
- Der Sitzungs-Endpunkt gibt das Token ausschliesslich an die exakt erlaubten lokalen SILMO-Ursprünge aus; das Token darf nicht in GitHub, Projektdateien oder Screenshots gespeichert werden.
- Der Dienst darf nicht auf `0.0.0.0` oder eine LAN-Adresse umgestellt werden.
- Die direkte Verbindung dieses ChatGPT-Chats zum lokalen Windows-Dienst besteht weiterhin nicht. Das Bedienfeld wird lokal in SILMO bedient; der Chat kann es nicht selbstständig fernsteuern.
- Keine Druckersteuerung oder Druckstartfunktion.
- Keine Drucker-Zugangscodes, Passwörter oder privaten Netzwerkdaten speichern.
- Kein automatischer Druckstart. Eine spätere Druckfunktion braucht eine separate, sichtbare Bestätigung.

## Lizenz und Kosten
Bambu Studio ist AGPL-3.0-lizenziert. Diese Integration startet die separat installierte Anwendung als externes Programm und übernimmt keinen Bambu-Studio-Quellcode. Keine kostenpflichtigen API-Aufrufe oder Cloud-Dienste; kein zusätzlicher Software-Installer für die lokale Brücke.
