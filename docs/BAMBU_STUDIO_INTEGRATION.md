# SILMO ↔ Bambu Studio: lokale, kostenlose Verbindung

## Ziel
SILMO soll Modelle an die bereits installierte Bambu-Studio-Anwendung übergeben und deren offizielle lokale Kommandozeilenfunktionen nutzen. Der erste Adapter benötigt keine zusätzliche Laufzeit oder kostenpflichtigen Cloud-Dienst.

## Offiziell dokumentierte Funktionen
Die Bambu-Studio-Projekt-Wiki dokumentiert den Kommandozeilenaufruf und Optionen wie --info, --orient, --arrange, --slice und --export-3mf. Windows-Verhalten und einzelne Funktionen können je nach Programmversion variieren; die CLI muss deshalb auf dem konkreten Laptop praktisch geprüft werden.

Bambu Studio ist AGPL-3.0-lizenziert. Diese Integration startet die separat installierte Anwendung als externes Programm und übernimmt keinen Bambu-Studio-Quellcode. Falls später Quellcode kopiert oder verändert wird, müssen die AGPL-Pflichten gesondert eingehalten werden.

## Erster lokaler Adapter
Die Datei scripts/bambu-studio-bridge.ps1 ist ein PowerShell-Adapter für Windows. Er verwendet die bereits installierte EXE und benötigt keine zusätzliche Softwareinstallation.

Aktionen:
- Detect: findet die installierte EXE.
- Open: übergibt eine STL- oder 3MF-Datei an die grafische Anwendung.
- Info: fordert Modellinformationen über die CLI an.
- Prepare: fordert automatische Orientierung und Anordnung an und exportiert eine neue 3MF-Datei.
- Slice: fordert das Slicing aller Platten an und exportiert das Ergebnis als 3MF.

Beispiele in PowerShell aus dem SILMO-Projektordner:
    .\scripts\bambu-studio-bridge.ps1 -Action Detect
    .\scripts\bambu-studio-bridge.ps1 -Action Open -InputFile "C:\Modelle\Teil.3mf"
    .\scripts\bambu-studio-bridge.ps1 -Action Info -InputFile "C:\Modelle\Teil.3mf"
    .\scripts\bambu-studio-bridge.ps1 -Action Prepare -InputFile "C:\Modelle\Teil.3mf"
    .\scripts\bambu-studio-bridge.ps1 -Action Slice -InputFile "C:\Modelle\Teil.3mf"

Die Ausgabedatei wird standardmässig neben der Eingabedatei erstellt. Mit -OutputFile kann ein anderer Zielpfad festgelegt werden.

## Grenzen
- Das Skript startet keine Druckaufträge und verbindet sich nicht mit einem Drucker.
- Die CLI-Slicing-Unterstützung unter Windows muss auf dem installierten Build praktisch bestätigt werden. Bei manchen Windows-Versionen sind Konsolenausgaben unvollständig; der Adapter fängt stdout und stderr ab.
- Prepare und Slice sind Anfragen an Bambu Studio, keine Garantie, dass jede Eingabedatei oder jedes Druckprofil unterstützt wird.
- Ein Cloud-Chat kann nicht automatisch auf C:\ oder localhost des Laptops zugreifen. Der Adapter ist ein lokaler Baustein. Eine echte ChatGPT-zu-Laptop-Steuerung braucht später eine ausdrücklich eingerichtete, abgesicherte Verbindung oder einen unterstützten Connector.
- Keine Drucker-Zugangscodes, Passwörter oder privaten Netzwerkdaten in GitHub-Dateien speichern.

## Nächste Stufen
1. Auf dem Laptop Detect ausführen und die installierte EXE erkennen.
2. Mit einer Test-3MF Open und Info testen.
3. Prepare testen und prüfen, dass das Original unverändert bleibt.
4. Slice mit einem bekannten Druckprofil testen und Ausgabe kontrollieren.
5. Danach den Adapter als optionalen SILMO-Desktop-Baustein anbinden.
6. Drucker-LAN-Funktionen erst separat untersuchen und niemals ohne ausdrückliche Bestätigung einen Druck starten.

## Kosten- und Lizenzregel
- Keine kostenpflichtigen API-Aufrufe oder Cloud-Dienste.
- Keine zusätzliche Softwareinstallation für den ersten Adapter.
- Nur dokumentierte Bambu-Studio-Funktionen.
- Bambu Studio bleibt separat installiert und unter seiner eigenen Lizenz.
- Kein Merge oder Deployment ohne ausdrückliche Zustimmung.
