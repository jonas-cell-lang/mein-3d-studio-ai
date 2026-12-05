# SILMO ↔ Bambu Studio: lokale, kostenlose Verbindung

## Start unter Windows ohne Node.js
Die lokale Startumgebung verwendet Python aus der Standardbibliothek. Node.js, npm, zusätzliche Python-Pakete, Downloads und kostenpflichtige Dienste sind nicht erforderlich.

Im Projektordner `start-silmo-local.cmd` doppelt anklicken. Der Starter sucht zuerst `%LOCALAPPDATA%\\Python\\bin\\python.exe`, danach `py -3` und zuletzt `python`. Er installiert nichts.

Der kombinierte Dienst startet und ist lokal über localhost bzw. 127.0.0.1 erreichbar:
- SILMO: `http://127.0.0.1:4173/`
- Bambu-Brücke: `http://127.0.0.1:4174/`

Das Terminal offen lassen; beenden mit Ctrl+C. Beide Dienste binden nur an 127.0.0.1 und sind nicht über WLAN/Internet erreichbar.

## Sicherheit und Grenzen
- Neues zufälliges Sitzungstoken je Start, nur im Arbeitsspeicher.
- CORS nur für die exakten SILMO-Ursprünge auf Port 4173.
- Dateiaktionen benötigen Bearer-Token; nur STL/3MF und maximal 64 MB.
- Profilpfade werden nicht an den Browser ausgegeben; IDs werden lokal erneut aufgelöst.
- PowerShell-Adapter nutzt die installierte Bambu-Studio-CLI.
- Der Dienst startet keine Druckaufträge und baut keine Drucker-Netzwerkverbindung auf.

## API-Kompatibilität
Die Browser-Endpunkte bleiben gleich: `GET /health`, `GET /api/bambu/session`, sowie `POST /api/bambu/detect|profiles|open|info|prepare|slice`. Slicing-Einstellungen und Profil-IDs werden serverseitig validiert.

Bei einem Fehler das schwarze Fenster offen lassen und den vollständigen Text notieren. Die echte Laufzeitumgebung und die installierte Bambu-Studio-Version müssen auf dem Laptop getestet werden.
