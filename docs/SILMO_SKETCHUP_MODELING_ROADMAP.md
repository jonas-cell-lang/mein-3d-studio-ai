# SILMO – SketchUp-orientierter Modellierfahrplan

**Ziel:** SILMO soll eine möglichst vollständige, eigenständige Nachbildung des SketchUp-Desktop-Arbeitsablaufs für allgemeine 3D-Modelle werden. Die Modellierung von Gegenständen, Bauteilen, Werkzeugen, Maschinen und 3D-Druck-Modellen steht im Vordergrund. Architektur- und Figurenmodelle bleiben möglich, sind aber keine Voraussetzung und kein Schwerpunkt.

**Arbeitszweig:** `feature/sketchup-object-modeling-focus`

## Verbindliche Schutzregeln

- Bestehende Funktionen werden nicht entfernt, nur weil sie nicht zum ersten SketchUp-Werkzeugset gehören.
- Bestehende Projektdateien, Einheiten, Undo/Redo, STL-Import/-Export und OCCT-Funktionen müssen rückwärtskompatibel bleiben.
- Neue Funktionen zuerst isoliert entwickeln und testen.
- Kein Merge und keine Veröffentlichung ohne ausdrückliche Freigabe des Projektinhabers.
- SketchUp dient als Funktions- und Bedienungsreferenz. Es werden keine geschützten SketchUp-Codebestandteile, Markenassets oder proprietären Implementierungen übernommen.

## Verifizierter Ausgangspunkt

Die Bestandsaufnahme und der aktuelle Quellcode zeigen bereits:

- Grundkörper wie Würfel, Kugel, Zylinder, Kegel, Prisma und Torus.
- Auswahl, Mehrfachauswahl, Duplizieren, Löschen, Verschieben, Drehen und Skalieren von Objekten.
- 2D-Skizzen, Kurven, Freiformkonturen und räumliche Linien.
- Extrusion von Skizzen, Hohlrahmen, Boolesche Operationen, Loft und Sweep.
- Gruppierung, Spiegeln, Ausrichten, exakte Masse und Positionen.
- STL-Projektworkflow und 3D-Druckprüfung.
- OCCT/WASM als B-Rep-Kern für ausgewählte native Körper.
- Direkte 3D-Auswahl nativer OCCT-Flächen und -Kanten mit hervorgehobenen Overlays.

Wichtige Einschränkung: Die direkte Flächen-/Kantenauswahl ist derzeit an native OCCT-B-Rep-Körper gebunden. Normale Three.js-Meshes und importierte STL-Netze besitzen nicht automatisch dieselbe editierbare B-Rep-Topologie. Diese Grenze muss vor einer allgemeinen SketchUp-artigen Bearbeitung sauber gelöst werden.

## Entwicklungsreihenfolge

### 1. Modelliermodus und Auswahl vereinheitlichen
- Einen klaren Standardmodus für Modellieren festlegen.
- Objekt-, Flächen-, Kanten- und später Punkt-/Vertex-Auswahl als verständliche Auswahlmodi gestalten.
- Direkte Auswahl im 3D-Viewport priorisieren; Listen bleiben ergänzende Alternative.
- Auswahlvorschau, Hover-Hervorhebung, Mehrfachauswahl und Escape-Verhalten vereinheitlichen.
- Für OCCT-B-Rep und Mesh-Objekte klar anzeigen, welche Bearbeitungen jeweils unterstützt werden.

**Abnahme:** Auswahl verhält sich reproduzierbar; bestehende Objektwahl und OCCT-Flächen-/Kantenauswahl bleiben funktionsfähig.

### 2. Inferenz und Fangsystem
- Endpunkte, Mittelpunkte, Kanten, Flächen, Achsen, Schnittpunkte und Rasterpunkte erkennen.
- Fanghinweise direkt am Cursor anzeigen.
- Achsenbindung und Richtungs-Lock ergänzen.
- Fangtoleranzen zentral definieren und in Bildschirm-/Weltkoordinaten korrekt behandeln.

**Abnahme:** Wiederholbare Fangtests aus verschiedenen Kameraabständen und Modellgrössen bestehen.

### 3. Direkt auf Flächen zeichnen
- Linie, Rechteck, Kreis, Bogen und Freihandprofil direkt auf einer gewählten Fläche starten.
- Zeichenebene aus der Fläche und ihrer Orientierung ableiten.
- Exakte Längen, Radien, Winkel und numerische Eingabe unterstützen.
- Konturen mit vorhandener Skizzen- und Geometrie-Pipeline verbinden.

**Abnahme:** Konturen liegen exakt auf der Ziel-Ebene und bleiben nach Speichern/Wiederöffnen erhalten.

### 4. SketchUp-Kernwerkzeuge
In dieser Reihenfolge entwickeln bzw. vervollständigen:
1. Auswahl
2. Linie
3. Rechteck
4. Kreis und Bogen
5. Drücken/Ziehen (Push/Pull)
6. Verschieben
7. Drehen
8. Versetzen (Offset)
9. Massband/Messen
10. Radieren
11. Farbe/Material
12. Orbit, Pan und Zoom

**Abnahme:** Jedes Werkzeug besitzt klare Maus-/Touch-Abläufe, numerische Eingabe, Abbruch und Undo/Redo. Geometrieänderungen werden gegen mathematische Sollwerte getestet.

### 5. Modellstruktur
- Gruppen und Komponenten in einer konsistenten Hierarchie darstellen.
- Komponenteninstanzen und unabhängige Kopien unterscheiden.
- Tags/Ebenen, Sichtbarkeit und Sperren verbessern.
- Objektliste/Outliner und Eigenschaften auf den aktiven Auswahltyp abstimmen.

**Abnahme:** Gruppen und Komponenten bleiben nach Projekt-Roundtrip korrekt und Undo/Redo verändert keine fremden Objekte.

### 6. Arbeitsoberfläche
- Große, ruhige 3D-Arbeitsfläche.
- Zentrale Werkzeugleiste mit vertrauter SketchUp-artiger Reihenfolge.
- Kontextabhängige Eigenschaften statt überladener Werkzeuglisten.
- Materialien, Komponenten, Tags und Objektstruktur in seitlichen Panels.
- Erweiterte CAD-, Bildstudio- und Druckfunktionen behalten, aber klar getrennt vom Standard-Modellierablauf.

**Abnahme:** Die Hauptaufgaben sind ohne Wechsel durch viele Spezial-Unterseiten erreichbar.

## Technische Leitplanken

- OCCT ist die Quelle exakter B-Rep-Topologie für native OCCT-Körper; Three.js bleibt zunächst Anzeige-/Interaktionsschicht.
- Mesh-Objekte dürfen nicht fälschlich als B-Rep-Flächen/Kanten behandelt werden.
- Für allgemeine Modellbearbeitung ist eine klare Strategie nötig: Mesh-Editierfunktionen, B-Rep-Konvertierung oder ein hybrides Modellobjekt. Die Entscheidung wird anhand gleicher Referenzfälle und Tests getroffen.
- Einheiten bleiben zentral über `src/units.js`; keine neuen lokalen Umrechnungsfaktoren.
- Undo/Redo und Projektformat müssen jede neue Geometrieoperation vollständig erfassen.
- Fehlgeschlagene Geometrieoperationen dürfen das Originalmodell nicht beschädigen.

## Aktueller Umsetzungsstand auf dem Arbeitszweig

- Die erste sichtbare Auswahlhilfe ist im Viewport-Code ergänzt: Nicht ausgewählte Objekte erhalten beim Darüberfahren mit der Maus eine blaue Kontur.
- Die Vorschau wird beim Verlassen des Viewports, beim Start einer Auswahl-/Ziehaktion und im Zeichenmodus entfernt.
- Die Trefferprüfung berücksichtigt nur das tatsächlich vorderste Objekt. Ein dahinterliegendes Objekt darf nicht durch ein ausgewähltes Vordergrundobjekt hindurch hervorgehoben werden.
- Ein Browser-Regressionstest prüft das Erscheinen, die Objektzuordnung und das Entfernen der Kontur.
- Der Browser-Test wurde in dieser Entwicklungsumgebung noch nicht ausgeführt. Der Commit-Status meldet derzeit keine CI-Prüfungen; die Änderung gilt daher noch nicht als verifiziert.

## Neue Umsetzung: Modellier-Kürzel

- Die vorhandenen Skizzierwerkzeuge sind jetzt direkt über die SketchUp-orientierten Tasten erreichbar: **L** Linie, **R** Rechteck, **C** Kreis.
- Die Kürzel aktivieren den Zeichenmodus automatisch. Ein Werkzeugwechsel während des Zeichnens startet die Skizze nicht erneut.
- **Escape** beendet den aktiven Zeichenmodus.
- Es werden vorhandene Skizzierwerkzeuge verwendet; keine bestehende CAD-Funktion wurde entfernt.
- Browser-Regressionstests prüfen alle drei Kürzel sowie Escape. Der neue Testlauf muss noch erfolgreich abgeschlossen werden.

## Nächster konkreter Umsetzungsschritt

Das Inferenz-/Fangsystem ist umgesetzt und durch die vollständige Chromium-, WebKit- und Offline-Paketregression abgesichert. Auch das Zeichnen auf beliebig ausgerichteten ebenen Modellflächen ist bereits integriert: Der Browser-Test prüft alle sechs Flächenrichtungen eines gedrehten Körpers, echte Flächenklicks, senkrechte Extrusion, Undo/Redo, Projekt-Roundtrip sowie die Ablehnung gekrümmter Flächen. Der nächste grössere Entwicklungsschritt ist deshalb die Verallgemeinerung der direkten Auswahl und Bearbeitung auf gewöhnliche Three.js-Meshes und importierte STL-Netze. Dafür wird zuerst ein gemeinsames Auswahlmodell für native OCCT-B-Rep-Körper und Mesh-Objekte festgelegt; anschliessend folgen echte Mesh-Flächen-/Kantenoperationen mit Topologie- und Undo/Redo-Tests.


## Definition von „fertig“

SILMO gilt nicht schon dann als SketchUp-ähnlich, wenn die Oberfläche ähnlich aussieht. Die wichtigsten Werkzeuge müssen sich im realen Modellierablauf ähnlich bedienen lassen, geometrisch korrekte Ergebnisse erzeugen, numerische Eingaben unterstützen und zuverlässig mit Speichern, Wiederöffnen und Undo/Redo zusammenarbeiten.

## Browser-Test-Fix – 22. November 2026

- Der Browser-Workflow ist beim Hover-Auswahltest fehlgeschlagen: Die blaue Kontur wurde innerhalb des 3-Sekunden-Zeitlimits nicht sichtbar.
- Die allgemeinen Code-Checks waren erfolgreich; der 24'999-Punkte-Geometrie-Roundtrip war ebenfalls erfolgreich.
- Ursache noch nicht abschliessend bewiesen. Der Hover-Code deaktiviert die Vorschau absichtlich im Zeichenmodus. Der Browser-Test kann Zustand aus vorangegangenen Tests übernehmen.
- Testanpassung auf dem Feature-Branch: Vor der Hover-Prüfung wird ein eventuell noch aktiver Zeichenmodus über die normale UI beendet.
- Diese Anpassung ist noch nicht erneut durch CI bestätigt. Keine Aussage, dass der Browser-Test jetzt bestanden ist.

## Isolierter Modellier-Kurztest – 22. November 2026

- Hover-Erkennung prüft jetzt rekursiv auch Kind-Meshes und ordnet einen Treffer dem obersten SILMO-Szenenobjekt zu. So wird bei Gruppen nicht versehentlich nur ein Unter-Mesh hervorgehoben.
- Die Testpunkt-Ermittlung verwendet dieselbe rekursive Trefferlogik.
- Ein eigener Playwright-Kurztest prüft unabhängig vom grossen Browser-Szenario: L/R/C/Escape, blaue Hover-Kontur inklusive korrekter Objektzuordnung und freies Ziehen eines ausgewählten Objekts.
- Der Kurztest speichert bei Erfolg oder Fehler einen Screenshot als CI-Artefakt.
- Allgemeine Code-Checks: erfolgreich.
- Der isolierte Browser-Kurztest ist erfolgreich durchgelaufen: L/R/C/Escape, blaue Hover-Kontur mit korrekter Objektzuordnung und freies Objektziehen bestanden.
- Der grosse Browser-Workflow stoppt weiterhin an einem bereits vorher vorhandenen Test zur OCCT-Kantenerkennung (14-Pixel-Bildschirmtoleranz, Testzeile 598); der neue Kurztest läuft davor erfolgreich. WebKit wird wegen dieses vorherigen Chromium-Fehlers in diesem Workflow nicht mehr gestartet.
- Zeichnen direkt auf Objektflächen und Push/Pull sind weiterhin noch nicht implementiert. Der nächste Umsetzungsschritt ist die lokale Zeichenebene auf einer tatsächlich getroffenen ebenen Fläche; erst danach wird die Extrusion entlang der Flächennormalen umgesetzt.
- Der Kurztest wurde anschliessend erweitert, um zusätzlich einen Screenshot genau während der sichtbaren Hover-Kontur zu speichern; diese Screenshot-Erweiterung wartet noch auf einen eigenen CI-Lauf.

## Fokuswechsel: SketchUp zuerst, Spezialfunktionen im Hintergrund – 22. November 2026

Der Standardarbeitsbereich wird auf den häufigsten SketchUp-Modellierablauf ausgerichtet. Spezialfunktionen bleiben im Projekt erhalten, sollen aber nicht mehr den Einstieg und die normale Modellierfläche überladen.

### Im Vordergrund
- **Modellieren:** Grundkörper als Startformen, Objektliste und Duplizieren.
- **Zeichnen:** Linie, Rechteck, Kreis, Bogen und später direkt auf Modellflächen.
- **Bearbeiten:** Auswahl, Verschieben, Drehen, Skalieren, Kopieren und später Drücken/Ziehen.
- **Direkte Interaktion im 3D-Fenster:** Hover-Kontur, Flächen-/Kantenauswahl und intelligentes Fangen.
- **Präzision:** Masseingabe, Achsenbindung, Fangpunkte und Undo/Redo.
- **Ansicht:** Orbit, Pan und Zoom müssen beim Modellieren schnell erreichbar sein.

### Im Hintergrund – behalten, nicht löschen
- Boolesche Vereinigung, Abziehen und Schnittmenge: erweiterte CAD-Formoperationen.
- Loft, Sweep, Hohlrahmen und spezialisierte Kontur-/Wandfunktionen: Spezialwerkzeuge.
- OCCT-Diagnose und technische Prüfungen: Expertenzentrum.
- STL-/STEP-Import und -Export sowie Projektdatei-Funktionen: Projektbereich.
- Druckbett, Druckvorprüfung und Druckausrichtung: eigener 3D-Druck-Bereich.
- Bildstudio: eigener separater Bereich.
- Erweiterte Mess- und Analysefunktionen: Messen & Prüfen.

### Erste konkrete UI-Änderung
- Der bisherige Hauptreiter **„Erstellen“** heisst jetzt **„Modellieren“**.
- Die booleschen CAD-Operationen wurden aus dem normalen Modellierbereich in einen aufklappbaren Abschnitt **„Erweiterte CAD-Formoperationen“** im Expertenzentrum verschoben.
- Die vorhandenen Schaltflächen und Handler bleiben erhalten; es wurde keine Funktion gelöscht.
- Das ist eine erste, begrenzte Umordnung. Weitere Spezialwerkzeuge werden erst nach Prüfung ihrer Abhängigkeiten verschoben, damit keine bestehenden Arbeitsabläufe kaputtgehen.

### Nächste Entwicklungspriorität
Nach dieser Aufräumrunde geht es nicht um zusätzliche Spezialfunktionen, sondern um den eigentlichen SketchUp-Kern: **auf Flächen zeichnen → Kontur auswählen → Drücken/Ziehen → mit Fangpunkten und numerischen Eingaben präzisieren**.

## Verbindliche Fortschrittsmessung – 22. November 2026

Die Prozentanzeige wird bewusst streng und konservativ geführt. Sie ist keine Schätzung, wie viel Code bereits geschrieben wurde, sondern misst den Weg zum vom Projektinhaber definierten Endziel.

**100 % bedeutet erst dann:**
1. Alle für SILMO vorgesehenen SketchUp-Funktionen sind umgesetzt.
2. Jede Funktion wurde einzeln getestet.
3. Die Funktionen funktionieren auch zusammen in vollständigen Modellierabläufen.
4. Geometrie, Fangverhalten, numerische Eingaben, Undo/Redo sowie Speichern/Wiederöffnen sind zuverlässig geprüft.
5. Die vollständige Benutzeroberfläche wurde vom Projektinhaber praktisch geprüft und ausdrücklich als zufriedenstellend bestätigt.

**Bewertungsregeln:**
- Nicht implementierte Funktionen zählen nicht als fertig.
- Implementierte, aber nicht erfolgreich getestete Funktionen zählen nicht als verifiziert.
- Fehlgeschlagene oder noch laufende Tests erhöhen den Fortschritt nicht.
- Eine reine Code-Prüfung ersetzt keinen Funktionstest.
- Fortschritt wird in kleinen, nachweisbaren Schritten erhöht; bei Regressionen kann er auch sinken.
- Bei jeder Entwicklungsrückmeldung werden Gesamtfortschritt und aktueller Arbeitsschritt getrennt angezeigt.
- Die Prozentwerte sind eine konservative Projektmessung anhand der Roadmap, keine Behauptung einer mathematisch exakten Gleichheit mit SketchUp.

**Aktuelle konservative Gesamteinschätzung:** 10 %. Der zusätzliche Prozentpunkt basiert auf dem Ende-zu-Ende verifizierten Schnittpunktfang mit zwei realen 3D-Testkörpern sowie erfolgreich abgeschlossenen Code- und Browser-Prüfungen in Chromium und Safari-kompatiblem WebKit. Die Prozentzahl bleibt bewusst niedrig: Zahlreiche SketchUp-Kernwerkzeuge, die vollständige Modellierabdeckung und die persönliche UI-Abnahme fehlen noch. Frühere Prozentangaben sind historische Zwischenstände.

## Erster Fangtyp: sichtbare Modell-Eckpunkte – 24. November 2026

- Im Zeichenbereich gibt es nun einen separaten Schalter für den Eckpunktfang; der vorhandene Rasterfang bleibt unabhängig davon erhalten.
- Beim Zeichnen werden sichtbare Mesh-Eckpunkte auf der aktiven Zeichenebene innerhalb einer Bildschirmtoleranz von 12 Pixeln gesucht.
- Verdeckte Eckpunkte werden durch einen zusätzlichen Sichtbarkeitstest verworfen.
- Ein grüner Punkt markiert die tatsächlich eingerastete Position.
- Die Kandidatensuche ist pro Zeichenstart zwischengespeichert und auf höchstens 6'000 Modellpunkte begrenzt.
- Unit-Tests decken die Bildschirmdistanz, Toleranzgrenze, ungültige Kandidaten und Sichtbarkeitsfilterung ab.
- Ein fokussierter Browser-Test prüft das Einrasten auf einer ausgewählten Würfelfläche. Der vollständige Browser-Workflow wurde am 24. November 2026 erfolgreich abgeschlossen: Chromium und Safari-kompatibles WebKit bestanden. Auch die Code-Prüfungen waren erfolgreich.

## Verifizierter Fang-/Zeichen-Meilenstein – 24. November 2026

- Der Eckpunktfang und der Rasterfang sind getrennt schaltbar. Der Regressionstest deaktiviert den Eckpunktfang gezielt, wenn ausschliesslich das 5-mm-Raster geprüft wird.
- Code-Prüfungen: erfolgreich.
- Isolierte SketchUp-Modellierinteraktionen: erfolgreich.
- Vollständige Browserinteraktionen in Chromium: erfolgreich.
- Vollständige Browserinteraktionen in Safari-kompatiblem WebKit: erfolgreich.
- Der Branch bleibt in Draft-PR #74. Es wurde nichts gemergt oder veröffentlicht.

## Zweiter Fangtyp: sichtbare Kanten-Mittelpunkte – 24. November 2026

- Der Fangalgorithmus erkennt Mittelpunkte von Randkanten und scharfen Modellkanten.
- Doppelte Mesh-Vertices werden vor der Kantenanalyse innerhalb einer kleinen geometrischen Toleranz zusammengeführt.
- Koplanare Dreiecksdiagonalen werden nicht als Modellkanten behandelt.
- Eckpunktfang und Kantenmittefang besitzen getrennte, standardmässig aktivierte Schalter.
- Die Kandidaten werden in Weltkoordinaten transformiert, auf die aktive Zeichenebene begrenzt und durch einen Sichtbarkeitstest gefiltert.
- Der grüne Fangmarker zeigt auch bei Kantenmitten die tatsächlich verwendete Position.
- Unit-Tests prüfen ein trianguliertes flaches Viereck, scharfe Kanten mit duplizierten Vertices sowie ungültige/degenerierte Geometrie.
- Der fokussierte Modellier-Browser-Test prüft Eckpunkt- und Kantenmittefang. Die Rasterprüfung schaltet beide Fangtypen gezielt aus, damit die Fangsysteme unabhängig getestet werden.
- Code-Prüfungen sowie vollständige Browserinteraktionen in Chromium und Safari-kompatiblem WebKit sind erfolgreich abgeschlossen (Workflow 45456547678). Auch der isolierte SketchUp-Modelliertest war erfolgreich.

## Dritter Fangtyp: Projektion auf sichtbare Modellkanten – 27. November 2026

- Ein eigener Schalter aktiviert die Projektion auf scharfe Modellkanten; Eckpunkt-, Kantenmitte- und Rasterfang bleiben unabhängig schaltbar.
- Die Kanten werden aus der Mesh-Geometrie ermittelt und für die Bildschirmprojektion auf die aktive Zeichenebene abgebildet.
- Die Mausposition wird auf das nächstgelegene sichtbare Kantensegment projiziert; die Position wird perspektivisch korrekt entlang des 3D-Segments interpoliert.
- Der Sichtbarkeitstest verwendet die ursprüngliche 3D-Kante, damit eine Projektion nicht versehentlich durch verdeckte Kanten ausgelöst wird.
- Unit-Tests prüfen Segmentprojektion, Interpolation, Endpunktbegrenzung, Pixel-Toleranz sowie ungültige und abgewiesene Segmente. Ein zusätzlicher Test prüft die perspektivisch korrekte Interpolation bei unterschiedlichen Kameratiefen.
- Der fokussierte Modellier-Browser-Test prüft die Projektion auf einer ausgewählten Fläche; die Testhilfe verwendet dieselbe Nächstsegment- und Sichtbarkeitsregel wie die Laufzeitfunktion.
- **Verifiziert:** Code-Prüfungen erfolgreich (Workflow 46034339121). Isolierter Modellier-Test erfolgreich; vollständige Browserinteraktionen in Chromium und Safari-kompatiblem WebKit erfolgreich (Workflow 46034339249).
- Der Browserlauf bestätigte zusätzlich den 24'999-Punkte-Geometrie-Roundtrip mit identischen Positionen, Normalen, UV-Koordinaten und Indizes sowie fünf zusätzliche OCCT-Ladezyklen.
- Das Test-Screenshot-Artefakt wurde erfolgreich hochgeladen. Es ist ein CI-Artefakt und keine hier eingebettete Live-Aufnahme.
- Der Branch bleibt in Draft-PR #74. Kein Merge und keine Veröffentlichung.

## Vierter Fangtyp: Schnittpunkte sichtbarer Modellkanten – 28. November 2026

- Eine neue reine Geometrie-Hilfsfunktion `findSegmentIntersections` erkennt innere Kreuzungen zweier projizierter Kantensegmente.
- Parallele, kollineare und reine Endpunktkontakte werden nicht als Schnittpunkte ausgegeben.
- Ein Bildschirmkreuzungspunkt wird nur akzeptiert, wenn die perspektivisch interpolierten 3D-Punkte der beiden Kanten räumlich höchstens 0,5 mm auseinanderliegen.
- Die Interpolation berücksichtigt unterschiedliche Kameratiefen. Die resultierende Fangposition wird aus den räumlich passenden Punkten gebildet.
- Der Schnittpunktfang hat einen eigenen Schalter und ist standardmässig ausgeschaltet, damit bestehende Zeichenabläufe und Rastertests unverändert bleiben.
- Zur Laufzeit werden nur nahe Kantensegmente betrachtet; die Kandidatenmenge wird vor der paarweisen Schnittprüfung auf höchstens 64 Segmente begrenzt.
- Der Schnittpunkt wird zusätzlich mit der vorhandenen Sichtbarkeitsprüfung kontrolliert und konkurriert anhand des Bildschirmabstands mit den anderen Fangtypen.
- Die Fangarten werden bei nahezu gleichem Bildschirmabstand stabil priorisiert: Eckpunkt, Schnittpunkt, Kantenmitte, Kantenprojektion. Ein deutlich näherer Treffer gewinnt weiterhin unabhängig vom Typ. Die Tie-Band-Toleranz beträgt 0,35 Pixel.
- Unit-Tests prüfen korrekte Kreuzungen, parallele/kollineare/Endpunktfälle, räumlich auseinanderliegende Kanten und perspektivische Interpolation.
- Ein Ende-zu-Ende-Browser-Test erstellt zwei echte, flache Mesh-Quader in der Szene, richtet den Schnittpunktfang ein, bewegt den Mauszeiger auf den geometrischen Schnittpunkt und prüft den tatsächlich gesetzten Fangmarker samt Weltkoordinaten. Anschliessend werden die Testkörper entfernt und die Fangschalter zurückgesetzt.
- **Verifiziert:** Code-Prüfungen für Commit `606ea3f` erfolgreich (Workflow 46120288500). Der vollständige Browser-Workflow 46120288527 ist ebenfalls erfolgreich abgeschlossen: isolierte Modellierinteraktionen, Screenshot-Artefakt, Chromium und Safari-kompatibles WebKit bestanden.
- **Ende-zu-Ende bestätigt:** Der Browser-Test erzeugt zwei reale Mesh-Testkörper, prüft den aktiven Fangmarker und vergleicht dessen 3D-Weltposition mit dem erwarteten gemeinsamen Schnittpunkt. Die anschliessende Bereinigung der Testkörper und Rücksetzung der Fangschalter ist ebenfalls Teil des Tests.
- Der Branch bleibt in Draft-PR #74. Kein Merge, keine Veröffentlichung und kein Deployment.

## Nächster Umsetzungsschritt

Der Ende-zu-Ende-Test mit zwei realen Mesh-Körpern ist erfolgreich abgeschlossen. Die Fangpriorität wurde zusätzlich mit mehreren gleichzeitig aktivierten Fangarten in einem echten 3D-Test geprüft: Der Schnittpunktfang wird korrekt gewählt, wenn er innerhalb des definierten Tie-Bands liegt. Der vollständige Browser-Workflow mit Chromium und Safari-kompatiblem WebKit ist erfolgreich.

### Belastungstest der Feature-Kantenanalyse – 28. November 2026

- Ein Browser-Test erzeugt ein trianguliertes, flaches Gitter mit 6'561 Vertices und 12'800 Dreiecken.
- Erwartet werden ausschliesslich die 320 äusseren Feature-Kanten; die inneren koplanaren Triangulationsdiagonalen dürfen nicht erscheinen.
- **Gemessen:** 320 Feature-Kanten korrekt erkannt; Laufzeit rund 22,4 ms im Chromium-CI-Lauf.
- Die isolierten Modellierinteraktionen und der Screenshot-Artefakt-Upload waren erfolgreich.
- Der vollständige Browser-Workflow in Chromium und Safari-kompatiblem WebKit ist erfolgreich abgeschlossen. Auch alle Code-Prüfungen sind erfolgreich.
- Der Test ist ein gezielter Algorithmus-Benchmark auf einem flachen synthetischen Gitter. Er beweist noch keine gleichbleibende Leistung bei beliebig grossen oder komplexen realen Modellen.

Als Nächstes folgt ein Laufzeittest mit mehreren verschieden geformten Meshes und vielen Kanten, um Kandidatensammlung, Projektion und Sichtbarkeitsprüfung gemeinsam zu belasten. Danach wird die Achsenbindung (Richtungs-Lock) als weiterer zentraler SketchUp-Inferenzbaustein umgesetzt. Das aktuelle Fangsystem ist weiterhin nur ein Teil des vollständigen Inferenzsystems.

### Mehrfach-Mesh-Fangpipeline – Laufzeitmessung, 1. Dezember 2026

- Der Browser-Test erstellt 16 getrennte Mesh-Körper und misst die Fangpipeline gemeinsam mit den bereits vorhandenen Szenenobjekten.
- Im Messlauf waren 22 Mesh-Körper in der Szene; 200 Fangpunkt-Kandidaten wurden gesammelt und projiziert.
- **Gemessen im Chromium-CI-Lauf:** Kandidatensammlung 3,2 ms, Bildschirmprojektion 3,5 ms, Sichtbarkeitsprüfung 0,1 ms. In diesem konkreten Maus-/Kandidatenfall wurde ein Sichtbarkeits-Ray-Test ausgeführt.
- Der vollständige Browser-Workflow ist erfolgreich abgeschlossen: isolierte Modellierinteraktionen, Chromium und Safari-kompatibles WebKit bestanden. Die Code-Prüfungen sind ebenfalls erfolgreich.
- Einordnung: Dies ist eine erste kombinierte Laufzeitmessung mit mehreren getrennten Meshes, kein allgemeiner Benchmark für beliebig komplexe Szenen. Weitere Messungen mit dichterer Geometrie und mehr tatsächlich konkurrierenden Sichtbarkeitskandidaten bleiben sinnvoll.
- Branch bleibt in Draft-PR #74; kein Merge, keine Veröffentlichung und kein Deployment.

### Achsenbindung (Shift-Richtungs-Lock) – 1. Dezember 2026

- Beim Zeichnen einer Skizzenlinie kann die Shift-Taste die Bewegung auf eine Achse der aktiven Zeichenebene beschränken.
- Die reine Geometriefunktion wird für XY-, XZ- und YZ-Ebenen durch Unit-Tests geprüft.
- Ein Browser-Ende-zu-Ende-Test zeichnet eine Linie mit gedrückter Shift-Taste und prüft, dass nur die gewünschte Achsenrichtung verändert wird.
- Ein zusätzlicher Regressionstest lässt Shift los und prüft anschliessend eine freie diagonale Linie. Damit wird verhindert, dass die Achsenbindung nach dem Loslassen aktiv bleibt.
- **Verifiziert:** Code-Prüfungen erfolgreich (Workflow 46650984830); vollständige Browserinteraktionen in Chromium und Safari-kompatiblem WebKit erfolgreich (Workflow 46650984826).
- Die neue Mehrfach-Mesh-Laufzeitmessung und die Achsenbindung sind getrennte geprüfte Bausteine; sie bedeuten noch nicht, dass das gesamte SketchUp-Inferenzsystem fertig ist.

## Nächster Umsetzungsschritt

Als Nächstes wird die Fangpipeline mit einer anspruchsvolleren Szene geprüft: mehr unterschiedlich geformte Meshes, höhere Kantenanzahl und mehrere Kandidaten im Maus-Toleranzbereich. Dabei sollen Kandidatensammlung, Projektion und Sichtbarkeitsprüfung unter stärkerer Konkurrenz gemessen werden. Danach folgt die nächste Inferenzfunktion aus dem SketchUp-Workflow. Das aktuelle Fangsystem bleibt ein Teil des vollständigen Inferenzsystems.

### Erweiterter Mehrfach-Mesh- und Sichtbarkeitstest – 2. Dezember 2026

- Der Browser-Test erstellt 36 zusätzliche Mesh-Körper. Zusammen mit sechs bereits vorhandenen Modellkörpern verarbeitet die Fangpipeline **42 Meshes**.
- Im bestätigten Chromium-CI-Lauf wurden **440 Kandidaten gesammelt und projiziert**. Zwölf Kandidaten wurden gezielt einzeln auf Sichtbarkeit geprüft; alle zwölf waren in dieser Stichprobe sichtbar.
- **Gemessene Laufzeiten im bestätigten Chromium-Lauf:** Kandidatensammlung 5,9 ms; Bildschirmprojektion 6,9 ms; Sichtbarkeitsprüfungen für zwölf Kandidaten zusammen 1,8 ms.
- Ein zusätzlicher Verdeckungstest erzeugt einen Zielkörper und einen davorliegenden Körper. Der verdeckte Fangpunkt wird weiterhin gefunden, aber korrekt als **nicht sichtbar** eingestuft; ein freier Punkt desselben Zielkörpers bleibt sichtbar.
- Die Sichtbarkeitsprüfung berücksichtigt jetzt den **ersten beziehungsweise nächstgelegenen Raycast-Treffer**. Ein weiter hinten liegender Treffer darf einen davorliegenden verdeckenden Körper nicht überstimmen.
- Die Testszene wird für die isolierten Schnittpunkt- und Verdeckungstests von anderen Raycast-Zielen getrennt; die zuvor vorhandenen Objekte werden anschliessend wieder in die Liste aufgenommen.
- **Verifiziert:** Code-Prüfungen und vollständiger Browser-Workflow erfolgreich. Isolierte Modellierinteraktionen, Chromium und Safari-kompatibles WebKit bestanden (Browser-Workflow 46665044380; Code-Workflow 46665044519).
- Einordnung: Die Messwerte gelten für diese konkrete Testszene und die geprüfte Kandidatenstichprobe. Sie sind keine allgemeine Leistungszusage für beliebig grosse oder komplexe Modelle. Weitere Lasttests bleiben sinnvoll.

### Nächster Umsetzungsschritt

Die Shift-Achsenbindung ist bereits umgesetzt und getestet. Als nächster Inferenzbaustein folgt eine **automatische Achsen-Ausrichtungshilfe** beim Skizzieren: Sie soll nahe an horizontalen oder vertikalen Richtungen der aktiven Zeichenebene eine klare Vorschau geben, ohne die freie Bewegung dauerhaft zu sperren. Die bestehende Shift-Achsenbindung und alle bisherigen Fangarten müssen dabei unverändert weiter funktionieren.

Der Branch bleibt in Draft-PR #74. Kein Merge, keine Veröffentlichung und kein Deployment.

### Automatische Parallel-/Senkrecht-Ausrichtung an sichtbaren Modellkanten – 3. Dezember 2026

- Beim Zeichnen einer neuen Skizzenlinie kann SILMO die Richtung an einer sichtbaren Modellkante ausrichten: parallel oder senkrecht.
- Die Referenzkanten werden auf die aktive Skizzenebene bezogen, in Bildschirmnähe zur Maus gesucht und vor der Verwendung auf Sichtbarkeit geprüft.
- Die globale U-/V-Achseninferenz hat Vorrang. Die Kanteninferenz greift nur, wenn keine globale Achse innerhalb der Winkeltoleranz passt.
- Die Auswahl berücksichtigt den Abstand zur Maus, damit bei mehreren geometrisch ähnlichen Kandidaten die passende nahe Referenzkante gewählt wird.
- Unit-Tests prüfen parallele und senkrechte Richtungen, Winkeltoleranz sowie ungültige und degenerierte Eingaben.
- Der Browser-Ende-zu-Ende-Test verwendet einen gedrehten Referenzkörper und prüft beide Relationen anhand der tatsächlichen Vorschau-Geometrie.
- **Verifiziert:** Code-Prüfungen erfolgreich (Workflow 47081535999). Der vollständige Browser-Workflow 47081536088 ist erfolgreich: isolierte Modellierinteraktionen, Chromium und Safari-kompatibles WebKit bestanden. Die Protokolle bestätigen die Erkennung von «parallel» und «perpendicular».
- Die Funktion ist damit in den geprüften Testfällen abgeschlossen. Weitere Tests mit komplexeren Szenen und mehreren nahe beieinanderliegenden Referenzkanten bleiben sinnvoll.
- Branch bleibt in Draft-PR #74; kein Merge, keine Veröffentlichung und kein Deployment.

### Nächster Umsetzungsschritt

Als Nächstes wird die Parallel-/Senkrecht-Inferenz in anspruchsvolleren Szenen geprüft: mehrere nahe sichtbare Referenzkanten, unterschiedlich ausgerichtete Flächen und wechselnde Skizzenebenen (XY, XZ, YZ). Dabei wird insbesondere geprüft, dass globale U-/V-Ausrichtung weiterhin Vorrang hat, verdeckte Kanten nicht als Referenz dienen und die Fangarten sowie Shift-Achsenbindung unabhängig voneinander funktionieren.

### Verdeckte Referenzkanten ausschliessen – 3. Dezember 2026

- Ein zusätzlicher Browser-Ende-zu-Ende-Test legt eine grosse Verdeckungsfläche vor den gedrehten Referenzkörper und versucht danach erneut, eine Linie parallel zu dessen verdeckter Kante auszurichten.
- **Ergebnis:** Die verdeckte Referenzkante wird nicht als Ausrichtungsreferenz verwendet. Im bestätigten Chromium-Protokoll wurden acht nahe Kandidaten geprüft; alle acht wurden als nicht sichtbar verworfen (`visibleCount: 0`, `visibilityRejected: 8`). Die Vorschau blieb frei beweglich und zeigte keine Kanteninferenz.
- Die bereits bestehenden Tests für sichtbare parallele und senkrechte Referenzkanten liefen im selben Browserlauf ebenfalls erfolgreich.
- **Verifiziert:** Code-Prüfungen erfolgreich (Workflow 47093125854). Der vollständige Browser-Workflow 47093125523 ist erfolgreich abgeschlossen: isolierte Modellierinteraktionen, Chromium und Safari-kompatibles WebKit bestanden. Die Testprotokolle bestätigen den Verdeckungstest in Chromium; beide Browserläufe beendeten den gesamten Testjob erfolgreich.
- Ein aktuelles Screenshot-Artefakt wurde für diesen Lauf hochgeladen. Der Testnachweis belegt die geprüften Fälle, nicht jede denkbare Kameraposition oder beliebig komplexe Szene.
- Branch bleibt in Draft-PR #74; kein Merge, keine Veröffentlichung und kein Deployment.

### Nächster Umsetzungsschritt

Als Nächstes wird die Zusammenarbeit der Inferenzfunktionen systematisch geprüft: Shift-Achsenbindung zusammen mit automatischer U-/V-Ausrichtung, Parallel-/Senkrecht-Ausrichtung an sichtbaren Modellkanten und den Fangarten. Dabei werden insbesondere Prioritäten, Umschalten während einer laufenden Linie, Loslassen von Shift sowie XY-, XZ- und YZ-Ebenen geprüft. Erst wenn diese Interaktionen zuverlässig funktionieren, wird die nächste Funktion als abgeschlossen dokumentiert.


### Priorität von Shift gegenüber automatischer Kanteninferenz – 3. Dezember 2026

- Ein zusätzlicher Ende-zu-Ende-Test prüft die Kombination aus gedrückter Shift-Taste und automatischer Parallel-/Senkrecht-Ausrichtung an sichtbaren Modellkanten.
- **Ergebnis:** Shift unterdrückt die automatische Referenzkanten-Inferenz zuverlässig und erzwingt die gewählte U-/V-Achse der aktiven Skizzenebene.
- Der Test prüft die tatsächlich erzeugte 2D-Linie und bestätigt, dass die Bewegung entlang der gesperrten Achse erfolgt. Die Diagnose zeigt eine line2d-Skizze und eine aktive Achsenvorschau.
- Die vorherigen Tests für sichtbare Parallel-/Senkrecht-Ausrichtung, verdeckte Referenzkanten und freie Zeichnung bleiben Teil desselben vollständigen Browserlaufs.
- **Verifiziert:** Code-Prüfungen erfolgreich (Workflow 47095821154). Vollständiger Browser-Workflow erfolgreich (Workflow 47095821147): isolierte Modellierinteraktionen, Chromium und Safari-kompatibles WebKit bestanden.
- Zusätzlich erfolgreich: OCCT-Roundtrip-Stresstest mit fünf zusätzlichen Ladezyklen; Geometrie-Roundtrip mit 24'999 Punkten und exakt erhaltenen Positionen, Normalen, UV-Koordinaten und Indizes; Undo/Redo-Stresstest.
- Ein Screenshot-Testartefakt wurde hochgeladen. Es wurde hier nicht heruntergeladen und visuell geprüft; daher wird daraus keine Aussage über eine persönliche UI-Abnahme abgeleitet.
- Branch bleibt in Draft-PR #74. Kein Merge, keine Veröffentlichung und kein Deployment.

### Nächster Umsetzungsschritt

Die Prioritätsregeln zwischen Shift und automatischer Referenzkanten-Inferenz sind nun für den geprüften Fall bestätigt. Als Nächstes wird die gesamte Zeichen-Inferenz über längere, kombinierte Abläufe geprüft: mehrere Linien hintereinander, Werkzeugwechsel, Wechsel der Skizzenebene und Wechsel zwischen Fangarten. Dabei müssen Fangmarker, Vorschaufarbe, Achsenbindung und Abbruchzustände nach jedem Schritt korrekt zurückgesetzt werden. Anschliessend folgt die nächste grössere SketchUp-Kernfunktion auf dem Weg zu «auf Flächen zeichnen → Drücken/Ziehen».

### Kombinierte Zeichen-Inferenz und Modellier-Regressionslauf – 3. Dezember 2026

- Der vollständige Browserlauf auf dem PR-Stand `090d8c074d092651b5fdadf69bc107503b0d757e` wurde erfolgreich abgeschlossen.
- **Chromium und Safari-kompatibles WebKit bestanden**; auch die isolierten SketchUp-Modellierinteraktionen waren erfolgreich.
- Der Lauf umfasst die zuvor ergänzten Prüfungen für sichtbare und verdeckte Referenzkanten, Parallel-/Senkrecht-Inferenz, Shift-Achsensperre und deren Priorität sowie konkurrierende Fangarten.
- Zusätzlich erfolgreich: OCCT-Roundtrip mit fünf zusätzlichen Ladezyklen; Geometrie-Roundtrip mit 24'999 Punkten, bei dem Positionen, Normalen, UV-Koordinaten und Indizes exakt erhalten blieben; Undo/Redo-Stresstest.
- Der Testjob lud ein Screenshot-Artefakt hoch. Das Artefakt wurde nicht visuell geprüft; daraus wird keine Aussage über eine persönliche UI-Abnahme abgeleitet.
- Der erfolgreiche Lauf bestätigt die enthaltenen Testfälle, nicht jede denkbare Zeichenfolge oder beliebig komplexe Szene.
- Branch bleibt in Draft-PR #74. Kein Merge, keine Veröffentlichung und kein Deployment.

### Nächster Umsetzungsschritt

Als Nächstes wird ein gezielter Browser-Ende-zu-Ende-Test für längere Zeichenabläufe ergänzt: mehrere Linien nacheinander, Werkzeugwechsel, Ebenenwechsel, Fangarten umschalten, Skizze abbrechen und direkt neu beginnen. Nach jedem Übergang werden Vorschau, Fangmarker und Inferenzzustand geprüft, damit keine alten Zustände in die nächste Skizze übernommen werden. Erst danach folgt der nächste grössere SketchUp-Kernschritt.


### Zeichenstatus nach Werkzeug-, Abbruch- und Ebenenwechsel – 3. Dezember 2026

- Der neue Browser-Ende-zu-Ende-Test prüft drei Zustandsübergänge: Werkzeugwechsel während einer Skizze, expliziter Skizzenabbruch und Wechsel der aktiven Skizzenebene.
- Nach jedem Übergang werden alter Entwurf, Inferenzquelle, Vorschaufarbe und Fangmarker geprüft. Alte Zeichen- oder Fangzustände dürfen nicht in den nächsten Schritt übernommen werden.
- Der Test verwendet für den Ebenenwechsel ein direkt ausgelöstes `change`-Ereignis am vorhandenen Auswahlfeld, weil dieses Feld im betreffenden UI-Zustand visuell verborgen ist. Dadurch wird der tatsächliche Anwendungs-Eventpfad geprüft, ohne eine nicht sichtbare Bedienoberfläche zu erzwingen.
- **Verifiziert:** Code-Prüfungen erfolgreich (Workflow 47100103683). Vollständiger Browser-Workflow erfolgreich (Workflow 47100103696): isolierte Modellierinteraktionen, Chromium und Safari-kompatibles WebKit bestanden.
- Damit ist der gezielte Regressionstest für das Zurücksetzen der Zeichen-Inferenz in diesen drei Übergängen bestanden. Das ersetzt keine Prüfung aller möglichen Werkzeug- und Ebenenkombinationen.
- PR #74 bleibt offen und Draft. Kein Merge, keine Veröffentlichung und kein Deployment.

### Nächster Umsetzungsschritt

Die Zeichen-Inferenz-Zustandswechsel sind für die geprüften Fälle abgesichert. Als nächster grösserer Modellierschritt wird die vorhandene Flächen-Skizze mit dem Drücken/Ziehen-Workflow weiter geprüft und vervollständigt: zuerst die Grenzen der aktuell unterstützten planaren Mesh-Flächen klar abdecken, danach die Geometrieerzeugung, Ausrichtung und Undo/Redo-Integration in zusammenhängenden Browserabläufen testen. Native OCCT-B-Rep-Flächen und gekrümmte Flächen bleiben separat zu behandeln und dürfen nicht als bereits unterstützt dargestellt werden.


### Drehwerkzeug: Winkelanzeige blockiert den Drehring nicht mehr – 3. Dezember 2026

- Die Browserdiagnose zeigte, dass das Winkel-Eingabefeld `rotationAngleLabel` über dem berechneten Ringpunkt lag und den Pointer-Klick abfing.
- Die Positionierung der Anzeige wurde geändert: Sie wird neben dem Drehzentrum ausserhalb des Ringbereichs platziert; bei wenig Platz wird die alternative Seite verwendet.
- **Verifiziert:** Code-Prüfungen erfolgreich (Workflow 47169294581). Vollständiger Browser-Workflow erfolgreich (Workflow 47169294615): isolierte SketchUp-Modellierinteraktionen, Chromium und Safari-kompatibles WebKit bestanden.
- Das Testprotokoll bestätigt ausdrücklich den Moduswechsel und den Drehring im Ende-zu-Ende-Modellierablauf. Zusätzlich blieben die geprüften Modellierwerkzeuge, Undo/Redo und Geometrie-Roundtrip erfolgreich.
- Die Prüfung bestätigt den getesteten Ablauf und die verwendete Bildschirmgrösse; sie ist keine persönliche UI-Abnahme für alle Fenstergrössen.
- Branch bleibt in Draft-PR #74. Kein Merge, keine Veröffentlichung und kein Deployment.

### Nächster Umsetzungsschritt

Als Nächstes wird die Flächen-Skizze mit dem Drücken/Ziehen-Workflow systematisch geprüft und vervollständigt. Zuerst werden die Grenzen der aktuell unterstützten planaren Mesh-Flächen abgedeckt, danach Geometrieerzeugung, Ausrichtung und Undo/Redo in zusammenhängenden Browserabläufen. Native OCCT-B-Rep-Flächen und gekrümmte Flächen bleiben getrennt zu behandeln und dürfen nicht als bereits allgemein unterstützt gelten.


### Flächenskizze: sechs Hauptrichtungen der Zeichenebene – 3. Dezember 2026

- Der fokussierte Browser-Test wählt die sechs Seiten eines Testkörpers einzeln und prüft die resultierende Flächennormale.
- Für jede Seite wird geprüft, dass U-, V- und Normalenvektor normiert und paarweise orthogonal sind. Die Normale muss mit der tatsächlich getroffenen Flächenrichtung übereinstimmen.
- **Verifiziert:** Code-Prüfungen erfolgreich (Workflow 47171344827). Vollständiger Browser-Workflow erfolgreich (Workflow 47171344776): isolierte SketchUp-Modellierinteraktionen, Chromium und Safari-kompatibles WebKit bestanden.
- Der bestehende Ende-zu-Ende-Test zeichnet weiterhin ein Rechteck auf einer ausgewählten Modellfläche und extrudiert es senkrecht zur Fläche. Der OCCT-Solid besitzt im Test das erwartete Volumen von 8 mm³ und bleibt auf der gewählten Flächenebene ausgerichtet.
- Abdeckung: sechs Hauptrichtungen und ein vollständiger Zeichen-/Extrusionsfall. Beliebig gedrehte Flächen, wiederholte Extrusionen und Undo/Redo direkt nach einer Flächenextrusion sind damit noch nicht vollständig abgedeckt.
- Branch bleibt in Draft-PR #74. Kein Merge, keine Veröffentlichung und kein Deployment.

### Nächster Umsetzungsschritt

Als Nächstes wird die Flächenskizze auf einem gedrehten Testkörper geprüft. Der Browser-Test soll die tatsächliche Welt-Normale einer gedrehten Fläche verwenden, darauf eine Kontur zeichnen, die Extrusion entlang dieser Normalen messen und anschliessend Undo/Redo sowie Speichern/Wiederöffnen prüfen. Die Unterstützung bleibt zunächst auf planare Mesh-Flächen und die bereits vorhandene OCCT-Extrusionspipeline begrenzt.


### Gedrehte Flächenskizze: OCCT-B-Rep und Undo/Redo synchronisiert – 3. Dezember 2026

- Der erste Rotations-Browserlauf deckte eine echte Inkonsistenz auf: Das Vorschau-/Three.js-Mesh wurde in die gewählte Flächenorientierung gedreht, während der OCCT-Worker die Kontur weiterhin in der XY-Ebene extrudierte. Dadurch passten die achsenparallelen Begrenzungsabmessungen von Worker-Mesh und Vorschau nicht zusammen; die OCCT-Aufwertung blieb im Fallback.
- Behoben: Die ausgewählte lokale Zeichenebene (U-, V- und Normalenachse) wird jetzt in den Skizzenmetadaten gespeichert und an `createExtrusion` übergeben. Der Worker erstellt die 3D-Kontur in dieser Ebene und extrudiert entlang der tatsächlichen Flächennormalen. Die Standard-XY-Extrusion bleibt als Rückwärts-kompatibler Standard erhalten.
- Die Worker-Eingabe validiert die Achsen auf endliche, normierte, orthogonale und rechtshändige Basisvektoren.
- Der Browser-Test dreht den Testkörper um 30°, wählt alle sechs Seiten, zeichnet ein Rechteck auf der ausgewählten Fläche und misst die resultierende Extrusion entlang der Welt-Flächennormalen.
- Undo/Redo ist im selben Ablauf geprüft: Undo entfernt den neuen Körper; Redo stellt Skizzenmetadaten und OCCT-B-Rep-Worker-Handle wieder her. Das wiederhergestellte Volumen beträgt erneut 8 mm³.
- **Verifiziert:** Code-Checks erfolgreich (Workflow 47176316190). Isolierte OCCT-Kernel- und Browser-Worker-Prüfung erfolgreich (Workflow 47176316345). Vollständiger Browser-Workflow erfolgreich (Workflow 47176316269): isolierter Modellier-Kurztest, Chromium und Safari-kompatibles WebKit bestanden.
- Noch offen: Speichern und erneutes Öffnen eines Projekts mit gedrehter Flächenskizze sowie breitere Tests für beliebige Rotationswinkel und Innenkonturen.
- Branch bleibt in Draft-PR #74. Kein Merge, keine Veröffentlichung und kein Deployment.

### Nächster Umsetzungsschritt

Als Nächstes wird die Projekt-Persistenz geprüft: Eine gedrehte Flächenskizze mit ihrem U/V/Normalen-Frame und den OCCT-Metadaten speichern, Projektdatei neu laden und den OCCT-Worker-Handle zuverlässig neu aufbauen. Danach werden weitere Rotationswinkel und Konturen mit Innenlöchern ergänzt.


### Gedrehte Flächenskizze: Projekt speichern und wieder öffnen – 3. Dezember 2026

- Der vollständige Browserablauf speichert jetzt ein Projekt mit einem auf einer gedrehten Modellfläche erzeugten OCCT-Rechteckkörper in eine echte JSON-Projektdatei.
- Der Test prüft, dass Skizzentyp und U/V/Normalen-Frame in der Datei erhalten bleiben und die gespeicherte Normale mit der ausgewählten Flächennormale übereinstimmt.
- Danach wird die Datei in einem frischen Browserkontext geöffnet. Der Projektimport muss den Skizzenkörper und seine Orientierung wiederherstellen und den OCCT-B-Rep-Worker-Handle neu aufbauen.
- **Verifiziert:** Der wiederhergestellte Körper ist erneut `occt-wasm`; das OCCT-Volumen beträgt wieder 8 mm³. Keine Browserfehler im Roundtrip.
- **Gesamter Testlauf erfolgreich:** Code-Checks (Workflow 47179134311), isolierte OCCT-Kernel-/Worker-Prüfung (Workflow 47179134667), vollständiger Browserlauf (Workflow 47179134563) einschliesslich Chromium und Safari-kompatiblem WebKit.
- Ein anfänglicher Testlauf scheiterte nur daran, dass nach dem Speichern der Test die Zeichen-Unterregisterkarte nicht wieder aktiviert hatte. Der Testablauf wurde korrigiert; der vollständige erneute Lauf ist erfolgreich.
- Branch bleibt in Draft-PR #74. Kein Merge, keine Veröffentlichung und kein Deployment.

### Nächster Umsetzungsschritt

Als Nächstes werden weitere frei gedrehte Flächenwinkel sowie Innenkonturen/Hohlprofile getestet. Danach folgt eine gezielte Prüfung von Flächen-Skizzen auf mehreren gekrümmten oder nicht-planaren Flächen, wobei nicht-planare Flächen nur dann als unterstützt gelten dürfen, wenn eine echte lokale Projektion und gültige B-Rep-Topologie vorhanden ist.

### Gedrehte Flächenskizzen mit Innenkontur – 4. Dezember 2026

- Der OCCT-Browser-Test prüft eine quadratische Aussenkontur (10 × 10 mm) mit quadratischer Innenkontur (4 × 4 mm) und 3 mm Extrusion.
- Derselbe Fall wird auf drei unterschiedlich gedrehten Zeichenebenen ausgeführt.
- **Erwartetes und geprüftes Volumen:** 252 mm³ je Testkörper. Zusätzlich werden Solid-Typ, Worker-Volumen, Dreiecksnetz und die Extrusionsausdehnung entlang der tatsächlichen Flächennormalen geprüft.
- **Verifiziert:** Code-Prüfungen, isolierter OCCT-Kerntest und vollständiger Browser-Workflow für Commit `911c218` erfolgreich.
- Damit sind beliebig ausgerichtete Zeichenebenen und Innenkonturen in den konkret geprüften Fällen abgedeckt; dies ist keine allgemeine Aussage über alle Konturformen oder beliebige B-Rep-Topologien.

### Gekrümmte Flächen korrekt abweisen und Flächenauswahl abbrechen – 4. Dezember 2026

- Der Browser-Test wählt eine gekrümmte Kugelfläche und prüft, dass sie nicht fälschlich als ebene Zeichenfläche akzeptiert wird.
- Die Anwendung zeigt den Hinweis, dass die Fläche gekrümmt oder nicht eindeutig eben ist. Der Flächenauswahlmodus bleibt aktiv, damit eine andere Fläche gewählt werden kann.
- Der Test prüft zusätzlich, dass die Auswahl über einen erneuten Klick auf die Flächenauswahl-Schaltfläche sauber abgebrochen werden kann.
- **Verifiziert für Commit `bafe794`:** Code-Prüfungen erfolgreich (Workflow 47292938644), isolierter OCCT-Kerntest erfolgreich (Workflow 47292938552) und vollständiger Browser-Workflow erfolgreich (Workflow 47292938559).
- Gekrümmte Flächen werden damit bewusst abgewiesen und sind **noch nicht** für direktes Flächenzeichnen oder Push/Pull unterstützt. Eine echte Unterstützung benötigt eine eigene gekrümmte Skizzen-/Projektionslogik und darf nicht durch eine ebene Näherung vorgetäuscht werden.
- Branch bleibt in Draft-PR #74. Kein Merge, keine Veröffentlichung und kein Deployment.

### Nächster Umsetzungsschritt

Als Nächstes wird die Flächenauswahl auf unterschiedlich triangulierten planaren Meshes geprüft: Ein und dieselbe ebene Fläche kann aus mehreren Dreiecken bestehen. Der Test soll sicherstellen, dass die Flächenerkennung nicht an internen Triangulationskanten scheitert, die Zeichenebene stabil bleibt und die Flächenauswahl bei echten scharfen Kanten weiterhin eindeutig ist. Erst danach wird der Push/Pull-Ablauf auf wiederholte Extrusionen und komplexere Konturen ausgeweitet.

## Push/Pull – technischer Stand 5. Dezember 2026

Die ausgewählte Funktion A (SketchUp-artiges Drücken/Ziehen) ist im nativen OCCT-B-Rep-Workflow bereits umgesetzt:

- Ebenen können im 3D-Viewport direkt ausgewählt und hervorgehoben werden.
- Push/Pull funktioniert über numerische Millimeter-Eingabe und über Ziehen mit Maus/Pointer.
- Positive Abstände fügen Material hinzu; negative Abstände tragen Material ab.
- Nach jeder Änderung wird die neue B-Rep-Topologie erneut geladen, damit die nächste Fläche ohne manuellen Reload bearbeitet werden kann.
- Die Änderung wird als rekonstruierbare OCCT-Konstruktionsquelle gespeichert und ist für Undo/Redo vorgesehen.
- Der Browser-Test enthält mehrere aufeinanderfolgende Push/Pull-Schritte, Volumenprüfungen im Worker, Topologie-Neuladen sowie Undo/Redo-Prüfungen.

**Validierungsstatus:** Die Code-Checks waren auf Commit `1af03b035378cfd8e8f206a87884b2e7ed463e4c` erfolgreich. Der isolierte OCCT- und der Browser-Interaktionstest liefen beim letzten Abruf noch. Deshalb ist die vollständige Push/Pull-Abnahme noch nicht als abgeschlossen markiert.

### Push/Pull-Projekt-Roundtrip – 5. Dezember 2026

- Ergänzter Browser-Regressionstest für eine verschachtelte Konstruktionskette aus mehreren aufeinanderfolgenden Push/Pull-Schritten.
- Der Test speichert das Projekt als echte JSON-Datei, prüft die gespeicherten Push/Pull-Rezepte und öffnet die Datei in einem frischen Browserkontext.
- Nach dem Import muss der OCCT-Worker den Körper aus der ursprünglichen Box und den aufeinanderfolgenden Flächenoperationen neu aufbauen.
- Das wiederhergestellte B-Rep-Volumen muss exakt dem Volumen vor dem Speichern entsprechen; Browserfehler sind nicht zulässig.
- **Status:** Test ist ergänzt; die Abnahme gilt erst nach erfolgreichem CI-Lauf auf dem neuen Commit als verifiziert.

### Korrektur der Push/Pull-Projektvalidierung – 5. Dezember 2026

- Der neue Browser-Roundtrip-Test hat einen echten Schemafehler gefunden: `pushPull` war als OCCT-Konstruktionsquelle im Projektformat noch nicht zugelassen.
- Ergänzt: Validierung von Flächenindex, positivem oder negativem Abstand und rekursiver Basis-Konstruktionsquelle.
- Die maximale Rekursionstiefe wurde von 4 auf 32 erhöht, damit mehrere aufeinanderfolgende Modellierschritte gespeichert werden können, ohne unbegrenzte Konstruktionsketten zuzulassen.
- Unit-Tests decken gültige mehrstufige Ketten, ungültige Flächen-/Abstandswerte, unbekannte Basisquellen und eine überschrittene Rekursionstiefe ab.
- **Status:** Korrektur und Tests sind committed; die erneute Browser-/OCCT-CI-Abnahme steht noch aus.

### Push/Pull und lokale CAD-Laufzeit vollständig abgenommen – 5. Dezember 2026

- **Push/Pull-Projekt-Roundtrip verifiziert:** Mehrere verschachtelte Push/Pull-Schritte werden als echte Projektdatei gespeichert und in einem frischen Browserkontext wieder geöffnet. Die OCCT-Konstruktionskette wird rekonstruiert; das Volumen muss mit dem Zustand vor dem Speichern übereinstimmen.
- Der vollständige Browserlauf prüft direktes Ziehen, positives und negatives Push/Pull, mehrere aufeinanderfolgende Flächenoperationen, automatisches Neuladen der B-Rep-Topologie sowie Undo/Redo.
- **Alle Prüfungen erfolgreich für Commit `2b9bab5a1de1814a3b3a99a290ff2fff1bbe6c2e`:** Code-Checks (Workflow 47550062825), isolierter OCCT-Kernel (47550062808), SketchUp-Modellier-Kurztest, Chromium und Safari-kompatibles WebKit (Browser-Workflow 47550062813).
- Ein vollständiges Offline-CAD-Paket wurde mit Three.js, STL-Import/Export und OCCT-WASM erzeugt. Die Paketprüfung bestätigt alle benötigten Laufzeitdateien, keine leeren Dateien und keine Bambu-Dateien.
- Das Paket wurde zusätzlich lokal entpackt und getestet: Python-Server startet, Index/Worker/WASM werden ausgeliefert, gesperrte Git-Dateien liefern HTTP 403. Für den normalen Start ist kein Node.js oder npm nötig; Python-Standardbibliothek genügt.
- SILMO ist in diesem Branch jetzt ausschliesslich CAD. Bambu-spezifische Dienste, Dateien und UI sind entfernt und bleiben im separaten BambuLink-Projekt.
- **Noch nicht erledigt:** Das Offline-Paket ist erstellt und geprüft, aber noch nicht auf dem Laptop des Nutzers installiert oder dort im Browser getestet. PR #74 bleibt offen; kein Merge, keine Veröffentlichung und kein Deployment.

### Nächster Umsetzungsschritt

Als Nächstes wird die lokale Installation des geprüften Offline-Pakets auf dem Windows-Laptop kontrolliert und anschliessend die CAD-Bearbeitung erweitert. Der nächste Funktionsschwerpunkt ist die robuste Bearbeitung weiterer nativer B-Rep-Flächen und Kanten, ohne die bereits bestandenen Push/Pull-, Projekt-Roundtrip- und Undo/Redo-Tests zu schwächen.


### Offline-Paket-Browserabnahme – 5. Dezember 2026

- Der vollständige Browser-Workflow wurde auf Commit `f8a96d6d3acbb3f1afb8f7eb58f1a97cc97008f3` erfolgreich abgeschlossen: Code-Checks, isolierter OCCT-Kernel sowie Chromium und Safari-kompatibles WebKit.
- Zusätzlich wurde das tatsächlich gebaute und entpackte Offline-Paket in Chromium gestartet. Der Test prüft Startseite und 3D-Viewport, lädt Three.js/STL/OCCT-Dateien, initialisiert OCCT-WASM und erstellt einen 20 × 20 × 20-mm-Körper.
- Geprüft wurden 8000 mm³ Volumen, Abmessungen 20 × 20 × 20 mm, sechs Flächen und zwölf Kanten. Die Freigabe des Körpers und das Schliessen des Workers werden ebenfalls ausgeführt.
- Der Offline-Server verweigert Zugriffe auf interne Python-Skripte und `.git`-Dateien mit HTTP 403. Der Browser-Test prüft ausserdem, dass keine Bambu-Skripte eingebunden sind und keine Browserfehler auftreten.
- **Ergebnis:** Alle Schritte des GitHub-Workflows `47550867976` erfolgreich. Das Paket-Artefakt wurde heruntergeladen und die enthaltene ZIP-Datei unabhängig auf 59 Einträge, benötigte Laufzeitdateien und fehlende Bambu-Dateien geprüft.
- PR #74 bleibt offen und im Draft. Kein Merge, keine Veröffentlichung und kein Deployment. Das Paket ist noch nicht auf dem Windows-Laptop installiert.

### Nächster Entwicklungsschritt: native Flächen- und Kantenauswahl absichern

- Die bestehende Push/Pull-Funktion bleibt auf native OCCT-B-Rep-Körper begrenzt; gewöhnliche Meshes und importierte STL-Netze dürfen nicht so behandelt werden, als hätten sie automatisch editierbare B-Rep-Flächen.
- Als Nächstes werden Flächen- und Kantentreffer auf triangulierten planaren Meshes gezielt verglichen: interne Dreieckskanten dürfen keine künstlichen Modellkanten erzeugen, echte scharfe Kanten müssen auswählbar bleiben und die Auswahl muss über unterschiedliche Kameraabstände stabil sein.
- Danach folgt ein eigener Regressionstest für mehrere aufeinanderfolgende Bearbeitungen mit Fehlerabbruch: Wenn eine OCCT-Operation ungültige Geometrie erzeugt oder scheitert, müssen Originalkörper, Worker-Handle, Undo/Redo und gespeicherte Konstruktionsquelle unverändert bleiben.
- Erst nach diesen Tests wird entschieden, ob und wie Mesh-Objekte in echte B-Rep-Körper überführt werden. Eine blosse optische Mesh-Auswahl wird nicht als native CAD-Bearbeitung ausgegeben.

## Fortschrittskorrektur und Messbasis – 5. Dezember 2026

- Die zwischenzeitlich genannte Gesamtzahl von **25 %** wird zurückgenommen. Sie wurde nicht aus den Roadmap-Abnahmekriterien berechnet und war deshalb nicht belastbar.
- Als letzter vom Projektinhaber genannter Vergleichswert werden **12 % Gesamtfortschritt** weitergeführt. Dieser Wert ist eine konservative Zwischenbewertung, keine neu berechnete Messung.
- Es wird ausdrücklich **kein zusätzlicher Prozentpunkt** allein für weitere Commits, Codezeilen oder bestandene Einzeltests vergeben.
- Die zuletzt verifizierten Meilensteine umfassen unter anderem Fangarten für Eckpunkte, Kantenmitten, Kantenprojektionen und Schnittpunkte; Achsenbindung und Parallel-/Senkrecht-Inferenz; Zeichenstatus-Regressionen; planare Flächenskizzen und gedrehte OCCT-Extrusion mit Undo/Redo; sowie defensive Objekttransformationen.
- Noch nicht vollständig abgenommen sind unter anderem der breite SketchUp-Werkzeugumfang, Komponenten/Instanzen, vollständige Flächen-/Kanten-/Punktbearbeitung, numerische Eingabe über alle Werkzeuge, komplexe Modellierabläufe, reale grosse CAD-Modelle, vollständige Projekt-Roundtrips für alle neuen Operationen und die persönliche UI-Abnahme.
- Für eine echte Neuberechnung wird die Roadmap künftig in gewichtete, einzeln abnehmbare Meilensteine aufgeteilt. Ein Meilenstein zählt erst nach Implementierung **und** bestandenem passendem Test; integrierte Abläufe und persönliche UI-Abnahme werden separat gewichtet. Bis diese Gewichtung dokumentiert und angewendet ist, bleibt der Gesamtwert bei **12 %** und wird nicht künstlich erhöht.
- Aktueller Code-Stand dieser Korrektur: Branch `feature/sketchup-object-modeling-focus`; die jüngsten Code- und isolierten OCCT-Prüfungen auf Commit `24e246253ccf17a80458810b64e3798f09d59632` sind erfolgreich. Der Browser-Workflow für diesen Commit war bei der letzten Abfrage noch in Bearbeitung.


## Erweiterte 3D-Messwerkzeuge – 7. Dezember 2026

- Das Messwerkzeug unterstützt nun **Abstand** zwischen zwei 3D-Punkten, **Winkel** über drei Punkte (Scheitelpunkt in der Mitte) und **Radius/Durchmesser** über drei nicht kollineare Punkte auf einem Kreis.
- Die Kreisbestimmung berechnet den räumlichen Umkreis in der durch die drei Punkte definierten Ebene. Kollineare bzw. nahezu kollineare Punkte werden abgewiesen; es wird keine unzuverlässige Kreisannahme aus beliebigen Flächenpunkten getroffen.
- Die Ergebnisse werden als typisierte Projektannotation gespeichert und beim Laden wiederhergestellt. Ältere Abstandsmessungen ohne Typkennung bleiben lesbar.
- Einheiten gelten für Längen, Radius und Durchmesser; Winkel werden in Grad dargestellt. Die gemeinsame Messliste unterstützt weiterhin Rückgängig und Alles löschen.
- Grenzen: Der Kreis wird aktuell durch drei vom Nutzer gewählte Modellpunkte definiert. Automatische Erkennung beliebiger Kreisbögen oder zylindrischer CAD-Flächen ist noch nicht enthalten. Winkelmessungen sind der kleinere Winkel zwischen den beiden Schenkeln (0–180°).
- Abnahme erfolgt erst nach erfolgreichem Unit-, Projektroundtrip- und Browser-CI-Lauf.


## Komponenteninstanzen unabhängig machen – 9. Dezember 2026

- Im Modellierbereich kann eine vollständige Komponenteninstanz jetzt über **„Komponente eigenständig machen“** von ihrer bisherigen Definition getrennt werden.
- Die Funktion kopiert die Geometrie jedes Bauteils und vergibt eine eigene Definitions- und Instanzkennung. Andere Instanzen und gemeinsam genutzte Geometrie bleiben bestehen.
- Die Kopie wird vollständig vorbereitet, bevor die Instanz geändert wird. Scheitert ein Geometrie-Klon, werden bereits angelegte Kopien freigegeben und Metadaten sowie Originalgeometrie bleiben unverändert.
- Die Teilezahl wird in Projektdateien gespeichert. Beim Wiederherstellen älterer Komponentenprojekte ohne diese Angabe wird sie aus der vollständigen Instanzstruktur ergänzt.
- Der Projektroundtrip prüft eine mehrteilige Definition, eine weiterhin verbundene Instanz und eine eigenständige Kopie. Nach dem erneuten Öffnen darf eine Geometrieänderung an der Kopie weder das Original noch die verbundene Instanz verändern.
- Unit- und Schema-Tests, isolierter Modellier-Test, Chromium, Safari-kompatibles WebKit und das Offline-Paket waren für Commit `5b5c78c` erfolgreich.
- Noch offen bleiben weitergehende Komponentenbearbeitung und die persönliche UI-Abnahme. Der konservative Gesamtfortschritt bleibt bei **12 %**; es wird kein Prozentpunkt allein für diesen Einzelmeilenstein ergänzt.



## Individuelle OCCT-Kantenrundungen – 11. Dezember 2026

- Die Kantenrundung kann neben einem gemeinsamen Radius jetzt pro ausgewählter Kante einen eigenen Start- und Endradius an den OCCT-Kern übergeben.
- Eingabeformat: ein Wertepaar je ausgewählter Kante, getrennt durch Semikolons; Start und Ende werden mit einem Schrägstrich getrennt. Beispiel: `1/1; 1,5/2`. Dezimalkommas werden unterstützt. Ein leeres Feld verwendet weiterhin den gemeinsamen Rundungsradius.
- Die UI verlangt genau ein Wertepaar je ausgewählter Kante und prüft beide Radien auf den erlaubten Bereich von 0,01 bis 2000 mm, bevor der Worker aufgerufen wird. Ungültige Eingaben verändern den Ausgangskörper nicht.
- Der Browser-Regressionstest prüft die Zurückweisung einer falschen Anzahl an Wertepaaren, die unveränderte Quellgeometrie und eine echte Rundung mit unterschiedlichen Start-/Endradien. Die vollständige CI-Abnahme läuft für den aktuellen Branch-Commit.
- Kein Fortschrittspunkt wird allein für diese Funktion vergeben; die konservative Gesamtbewertung bleibt bis zur gewichteten Roadmap-Abnahme bei **12 %**.


## Gewichtete Fortschrittsmessung und Abnahme – 11. Dezember 2026

Damit Prozentwerte nicht mehr nach einzelnen Commits oder Codezeilen geschätzt werden, gilt ab jetzt ein transparentes 100-Punkte-Modell. Die Punkte messen abgeschlossene, nutzbare Produktfähigkeiten; eine Funktion zählt erst nach Implementierung und passender automatisierter Abnahme.

| Produktbereich | Gewicht |
|---|---:|
| Benutzeroberfläche und Arbeitsabläufe | 10 Punkte |
| Auswahl, Inferenz und Fangsystem | 10 Punkte |
| 2D-Skizzen und Zeichnen | 15 Punkte |
| Volumenkörper, OCCT und Flächen-/Kantenbearbeitung | 20 Punkte |
| Objektbearbeitung und Transformationen | 10 Punkte |
| Gruppen und Komponenten | 10 Punkte |
| Projektformat, Speichern und Undo/Redo | 10 Punkte |
| Import, Export und Offline-Betrieb | 5 Punkte |
| Qualität, Robustheit und Performance | 5 Punkte |
| Durchgängige Arbeitsabläufe und persönliche UI-Abnahme | 5 Punkte |
| **Gesamt** | **100 Punkte** |

Der zuvor geführte konservative Stand von **12 %** wird als historischer Ausgangswert übernommen und nicht rückwirkend schöngerechnet. Neue Prozentpunkte werden ab diesem Ausgangswert nur für klar abgegrenzte, noch nicht gezählte Abnahmepakete vergeben. Ein Paket darf nicht gleichzeitig in mehreren Bereichen zählen.

### Abnahmepaket: native OCCT-Kantenauswahl und Kantenrundung – 1,0 Punkt

Dieses Paket belegt einen Punkt innerhalb des 20-Punkte-Bereichs für Volumenkörper und native B-Rep-Bearbeitung. Es umfasst gemeinsam die nutzbare Interaktion und deren Fehlerabsicherung:

- Native OCCT-Kanten werden aus der B-Rep-Topologie angezeigt und können direkt im 3D-Viewport ausgewählt werden.
- Der Klicktreffer wird anhand der projizierten Bildschirmdistanz mit einer Toleranz von 14 CSS-Pixeln bestimmt. Ein räumlicher Raycaster-Fallback ist entfernt, damit weit entfernte Klicks bei ungünstiger Zoomstufe keine Kante auswählen.
- Die Auswahl wird orange hervorgehoben und mit der Kantenliste synchronisiert.
- Für jede ausgewählte Kante können eigene Start- und Endradien eingegeben werden. Anzahl, Zahlenformat und Bereich von 0,01 bis 2000 mm werden vor dem Worker-Aufruf geprüft.
- Der OCCT-Kern erzeugt die echte Rundung. Regressionen prüfen unter anderem falsche Wertepaar-Anzahl, unveränderte Quellgeometrie bei ungültiger Eingabe und unterschiedliche Start-/Endradien.
- Ein zusätzlicher Browser-Regressionstest klickt ausdrücklich ausserhalb der Auswahl-Toleranz und kontrolliert, dass kein räumlicher Fallback eine Kante auswählt.

**Abnahmebelege für Commit `c8f9d7a0f078b835cd4a42ee89cf9a9fde255b6b`:**

- Code-Checks: Workflows `48796469546` und `48796481983` erfolgreich.
- Isolierter OCCT-Kernel: Workflow `48796482105` erfolgreich.
- Vollständige Browser- und Paketabnahme: Workflow `48796469496` erfolgreich. Enthalten sind der isolierte Modellier-Test, Chromium, Safari-kompatibles WebKit, Offline-Paketbau, Entpacken, lokaler Paketstart und Chromium-Smoke-Test des entpackten Pakets.
- Es gab in diesem Abnahmelauf keine fehlgeschlagenen Schritte.

**Fortschrittsstand: 13 von 100 Punkten = 13 %.** Die Erhöhung von 12 % auf 13 % beruht ausschliesslich auf diesem vollständig abgenommenen Paket. Sie bedeutet ausdrücklich nicht, dass die gesamte native Flächen-, Kanten- und Punktbearbeitung oder die persönliche UI-Abnahme bereits abgeschlossen ist.


## Native 3D-Kantenauswahl für Kantenfase und Projekt-Roundtrip – 11. Dezember 2026

- Die native OCCT-Kantenfase wird jetzt zusätzlich über einen direkten Klick auf die hervorgehobene 3D-Kante geprüft; die Auswahl wird mit der Kantenliste synchronisiert.
- Der Browser-Test verwendet denselben Bildschirm-Trefferpfad wie die Laufzeit und klickt innerhalb der definierten 14-Pixel-Toleranz. Eine künstliche Listen-Auswahl ersetzt den 3D-Klick nicht.
- Die ausgewählte native Kante wird orange markiert. Danach erzeugt OCCT eine echte B-Rep-Fase; das resultierende Volumen wird direkt mit dem Worker-Volumen verglichen.
- Undo rekonstruiert den ursprünglichen Quader, Redo rekonstruiert die Fase aus ihrer Konstruktionsquelle.
- Zusätzlich wird der gefaste Körper als echte Projektdatei gespeichert und in einem frischen Browserkontext wieder geöffnet. Der Test prüft die gespeicherte Kanten-ID, den Fasenabstand, die rekonstruierte OCCT-Quelle, das identische Volumen und Browserfehlerfreiheit.
- **Vollständig verifiziert für Commit `58d5822fbb187d670b4ce00cef67eecdfcaa3e1a`:** Code-Prüfungen (Workflow `48798889230`), isolierter OCCT-Kern (Workflow `48798894851`) sowie vollständiger Browser-Workflow (Workflow `48798889195`) erfolgreich. Der Browserlauf umfasst Chromium, Safari-kompatibles WebKit und das Offline-Paket mit entpacktem Start- und Chromium-Smoke-Test. Es gab keine fehlgeschlagenen Schritte.
- Dieses Paket ergänzt die zuvor abgenommene Kantenrundung um die direkt im Viewport auswählbare native Kantenfase und deren vollständigen Projekt-Roundtrip. Es wird nicht als allgemeine Mesh-Kantenbearbeitung gewertet.
- Kein Merge, keine Veröffentlichung und kein Deployment.

**Abnahmepaket: native 3D-Kantenfase mit Undo/Redo und Projekt-Roundtrip – 1,0 Punkt.**

**Fortschrittsstand: 14 von 100 Punkten = 14 %.** Die Erhöhung von 13 % auf 14 % beruht ausschliesslich auf diesem implementierten und vollständig automatisiert abgenommenen Paket. Die persönliche UI-Abnahme sowie weitere native Flächen-, Kanten- und Punktbearbeitung bleiben offen.


## Sichtbarkeitsgeprüfte native 3D-Kantenauswahl – 11. Dezember 2026

- Die Bildschirm-Trefferprüfung berücksichtigt jetzt zusätzlich die tatsächliche Vorderseite des ausgewählten OCCT-Körpers. Eine projizierte Rückkante wird verworfen, wenn sie hinter der zuerst getroffenen Körperoberfläche liegt.
- Die Tiefenprüfung verwendet den tatsächlichen Klickstrahl, den nächstgelegenen Punkt auf dem 3D-Kantensegment und eine kleine numerische Toleranz von 0,05 mm. Die perspektivische Rückrechnung des Bildschirmparameters verhindert, dass der Tiefentest bei schräg zur Kamera verlaufenden Kanten auf einem falschen Punkt stattfindet.
- Der Browser-Regressionstest sucht eine isolierte, tatsächlich verdeckte Rückkante und prüft, dass sie nicht durch den Körper hindurch ausgewählt werden kann. Der bestehende Test für eine sichtbare Kante innerhalb der 14-Pixel-Toleranz bleibt bestehen.
- Dieses Paket zählt erst nach erfolgreichem Code-, OCCT- und vollständigem Browser-CI-Lauf. Die Gesamtfortschrittszahl wird bis dahin nicht erhöht.

## Abnahmepaket: sichtbarkeitsgeprüfte native OCCT-Kantenauswahl – 1,0 Punkt

- Die Trefferprüfung kontrolliert nicht nur die projizierte Bildschirmdistanz, sondern auch, ob die angeklickte native OCCT-Kante tatsächlich vor der zuerst getroffenen Körperoberfläche liegt.
- Eine verdeckte Rückkante darf nicht durch einen Volumenkörper hindurch ausgewählt werden. Der Tiefentest verwendet den tatsächlichen Klickstrahl, den nächstgelegenen Punkt des 3D-Kantensegments und eine numerische Toleranz von 0,05 mm.
- Die perspektivische Interpolation berücksichtigt die Kameratiefe. Der Regressionstest untersucht mehrere Punkte je Kantenabschnitt, damit kurze sichtbare Teilstücke nicht fälschlich eine vollständig sichtbare Kante vortäuschen.
- Die Browserprüfung weist nach, dass eine verdeckte Kante nicht als Treffer zurückgegeben wird und die Auswahl einer sichtbaren Kante innerhalb der 14-CSS-Pixel-Toleranz weiterhin funktioniert.
- **Abnahmebelege für Commit `0b4d333bc62733bc9600c1fe55b7334d357002a4`:**
  - Code-Prüfungen: Workflow `48810381020` erfolgreich.
  - Isolierter OCCT-Kernel einschliesslich Chromium-Installation und echtem Browser-Web-Worker-Smoke-Test: Workflow `48810381054` erfolgreich.
  - Vollständige Browserinteraktionen: Workflow `48810380931` erfolgreich; Chromium, Safari-kompatibles WebKit sowie Bau und Smoke-Test des Offline-Pakets bestanden.
  - Alle drei Workflows liefen auf demselben Commit wie der aktuelle PR-Branch-Head. Alle Jobs und Einzelschritte wurden als erfolgreich abgeschlossen gemeldet.
- Dieses Paket zählt als eigener, noch nicht gezählter Abnahmeschritt innerhalb des 20-Punkte-Bereichs für native OCCT-B-Rep-Bearbeitung. Es wird nicht als allgemeine Mesh-Kantenbearbeitung gewertet.

**Fortschrittsstand: 15 von 100 Punkten = 15 %.** Die Erhöhung von 14 % auf 15 % beruht auf der implementierten, sichtbarkeitsgeprüften nativen 3D-Kantenauswahl und ihrer vollständigen automatisierten Abnahme. Weitere native Flächen-, Kanten- und Punktbearbeitung sowie die persönliche UI-Abnahme bleiben offen.



## Native OCCT-Flächen: Hover-Vorschau und Auswahlzustand – 11. Dezember 2026

- Die direkte native B-Rep-Flächenauswahl erhält eine eigene Hover-Vorschau: Die Fläche unter dem Mauszeiger wird cyan hervorgehoben, die dauerhaft ausgewählte Fläche bleibt orange.
- Der Hover-Zustand ist vom ausgewählten Flächenindex getrennt. Das Verlassen des Viewports oder das Deaktivieren des Auswahlmodus entfernt nur die Vorschau und lässt die bestehende Auswahl bestehen.
- Ein Klick übernimmt exakt die Fläche, die unter dem Zeiger getroffen wurde, setzt den Hover-Zustand zurück und synchronisiert die Flächenliste.
- Touch-Eingaben erzeugen keine Maus-Hover-Vorschau; die bestehende direkte Touch-/Klickauswahl bleibt davon unberührt.
- Der vollständige Browser-Test erzeugt einen echten OCCT-B-Rep-Quader, lädt dessen native Flächen und prüft Hover, 3D-Klick, Listen-Synchronisierung und Erhalt der Auswahl nach dem Verlassen des Viewports.
- Dieses Bedienungs- und Testpaket zählt noch nicht als zusätzlicher Fortschrittspunkt. Die Erhöhung erfolgt erst nach erfolgreichem Code-, OCCT- und vollständigem Browser-CI-Lauf.

### Sichtbarkeitsgeprüfte native OCCT-Flächenauswahl – 11. Dezember 2026

- Native Flächen-Hovervorschau, 3D-Klickauswahl und Push/Pull verwenden jetzt denselben Sichtbarkeitstest.
- Ein Raycast auf transparente Flächen-Overlays allein reicht nicht aus, weil er den visuellen Tiefentest ignoriert. Deshalb wird zusätzlich der erste echte Szenentreffer geprüft.
- Liegt ein anderes Modellobjekt vor dem ausgewählten OCCT-Körper, wird der Flächentreffer verworfen. Die Auswahl kann nicht mehr durch einen davorliegenden Körper hindurch erfolgen.
- Der Browser-Regressionstest prüft einen echten OCCT-Flächentreffer zunächst ohne Verdeckung und anschliessend mit einem temporären, davor platzierten Testkörper. Die temporäre Geometrie wird danach vollständig entfernt.
- Diese Änderung verbessert die Trefferzuverlässigkeit, zählt aber nicht als zusätzlicher Produktfortschrittspunkt. Die vollständige Abnahme erfolgt erst nach Code-, OCCT- und Browser-CI.

## Abnahmepaket: native OCCT-Flächenauswahl und interaktives Push/Pull – 11. Dezember 2026

- Native OCCT-B-Rep-Flächen können im 3D-Viewport direkt per Hover erkannt und per Klick ausgewählt werden. Die Vorschau und die dauerhafte Auswahl besitzen getrennte Zustände; die Flächenliste bleibt synchron.
- Die Trefferprüfung berücksichtigt die tatsächliche Sichtbarkeit. Eine Fläche hinter einem anderen Modellobjekt wird nicht durch transparente Overlays hindurch ausgewählt.
- Push/Pull ist sowohl als numerisch definierte Operation als auch als direkter Ziehvorgang im Viewport verfügbar. Der Browser-Test führt den Ziehvorgang auf einer tatsächlich sichtbaren nativen Fläche aus.
- Die OCCT-Prüfung kontrolliert echte B-Rep-Ergebnisse und Volumenwerte. Der Browserablauf prüft Material hinzufügen und abtragen, erneutes Modellieren auf aktualisierter Topologie sowie Undo/Redo.
- Die neue Geometrie wird nach dem Vorgang automatisch als native Topologie geladen, damit weitere Bearbeitungsschritte ohne manuelles Neuladen möglich sind.
- **Abnahmebelege für Commit `32bf15587657f14d2adf0fa164346a8942dfeb33`:**
  - Code-Prüfungen: Workflow `48831349319` erfolgreich (311 Tests bestanden, 0 fehlgeschlagen).
  - Isolierter OCCT-Kern: Workflow `48831349336` erfolgreich.
  - Vollständiger Browser- und Offline-Paketlauf: Workflow `48831336485` erfolgreich. Isolierter Modelliertest, Chromium, Safari-kompatibles WebKit, Offline-Paketbau, Entpacken, lokaler Start und Chromium-Smoke-Test bestanden.
  - Alle drei erfolgreichen Workflows beziehen sich auf denselben Commit wie der aktuelle Branch-Head. Der parallele Browserlauf `48831349223` war zum Zeitpunkt der Dokumentation noch aktiv; er ist für die Abnahme nicht erforderlich, da der vollständige Lauf `48831336485` bereits erfolgreich abgeschlossen wurde.
- Dieses Paket zählt als eigener, bisher nicht gezählter Produktfortschritt innerhalb des 20-Punkte-Bereichs für Volumenkörper und native B-Rep-Bearbeitung. Es umfasst die direkte native Flächenauswahl und den interaktiven Push/Pull-Modellierablauf; es wird nicht als allgemeine Mesh-Bearbeitung gewertet.
- Kein Merge, keine Veröffentlichung und kein Deployment.

**Abnahmepaket: native OCCT-Flächenauswahl und interaktives Push/Pull – 1,0 Punkt.**

**Fortschrittsstand: 16 von 100 Punkten = 16 %.** Die Erhöhung von 15 % auf 16 % beruht auf der implementierten und vollständig automatisiert abgenommenen nativen Flächenauswahl mit sichtbarkeitsgeprüftem interaktivem Push/Pull. Die persönliche UI-Abnahme sowie allgemeine Mesh-Flächenbearbeitung und weitere SketchUp-Kernwerkzeuge bleiben offen.


## Abnahmepaket: Inferenz- und Fangsystem für die Modellierung – 13. Dezember 2026

- Der Zeichenablauf unterstützt sichtbaren Endpunktfang und Kantenmittenfang. Die Tests prüfen den tatsächlichen Mausstart, den eingeblendeten Fangmarker und die eingerastete 3D-Weltposition.
- Die Kantenprojektion rastet auf eine beliebige Position entlang einer sichtbaren Modellkante ein. Der Test vergleicht den berechneten Fangpunkt mit der geometrisch erwarteten Weltposition.
- Der Schnittpunktfang erkennt die reale Kreuzung zweier Modellkanten und gewinnt bei gleichzeitig aktivierten Fangarten gegenüber weiter entfernten Eckpunkten und Kantenmitten.
- Verdeckte Fangpunkte werden durch einen Sichtbarkeitstest verworfen; sichtbare Vergleichspunkte bleiben fangbar.
- Die Fangpipeline wird mit 36 getrennten Mesh-Objekten geprüft. Kandidatensammlung, Projektion und Sichtbarkeit werden getrennt gemessen. Zusätzlich prüft ein dicht trianguliertes Gitter die Erkennung tatsächlicher Feature-Kanten statt interner Dreieckskanten.
- Shift-Achsenbindung und automatische Achsenausrichtung werden im echten Maus-/Tastatur-Zeichenablauf geprüft.
- **Abnahmebelege für den aktuellen Branch-Stand `4336a015bd18675d2ffd0448120a8835d6dd01db`:**
  - SILMO-Code-Checks: Workflow `49092241206` erfolgreich.
  - Isolierter OCCT-Kernel-Prototyp: Workflow `49092241264` erfolgreich.
  - Vollständiger Browser-Workflow: `49092241239` erfolgreich. Der Lauf umfasst den isolierten Modelliertest, Chromium, Safari-kompatibles WebKit sowie den Bau, das Entpacken, den lokalen Start und den Chromium-Smoke-Test des Offline-Pakets.
  - Die Push/Pull-Volumenprüfung vergleicht das Ergebnis mit der tatsächlich gemessenen Ziehstrecke und der nativen Flächenfläche. Dadurch wird die reale Geometrie geprüft, ohne eine Rundungsabweichung der Mausprojektion fälschlich als exakten Volumenfehler zu melden.
  - Alle drei Workflows beziehen sich auf denselben getesteten Code-Commit `4336a015bd18675d2ffd0448120a8835d6dd01db`; sämtliche Jobs und Einzelschritte sind erfolgreich abgeschlossen.
- Dieser Punkt zählt ausschliesslich für das implementierte und gezielt automatisiert abgenommene Inferenz-/Fangsystem. Er bedeutet nicht, dass sämtliche SketchUp-Inferenzfunktionen oder die allgemeine Bearbeitung beliebiger Mesh-Topologien fertig sind.

**Abnahmepaket: Inferenz- und Fangsystem – 1,0 Punkt.**

**Fortschrittsstand: 17 von 100 Punkten = 17 %.** Die Erhöhung von 16 % auf 17 % beruht auf dem gezielt browsergetesteten Inferenz-/Fangsystem. Persönliche UI-Abnahme, weitere SketchUp-Kernwerkzeuge und allgemeine Mesh-Bearbeitung bleiben offen.



## Abnahmepaket: allgemeine Mesh-Feature-Kantenauswahl – 13. Dezember 2026

- Gewöhnliche Three.js-Meshes können jetzt in einem eigenen Mesh-Kantenauswahlmodus direkt im 3D-Viewport ausgewählt werden. Die Funktion ist von der nativen OCCT-B-Rep-Kantenauswahl getrennt.
- Die Feature-Kanten-Erkennung unterstützt indizierte und nicht-indizierte Geometrie, darunter STL-ähnliche Meshes. Koplanare interne Dreiecksdiagonalen werden nicht als Modellkanten klassifiziert; offene Grenzen und echte scharfe Kanten werden erkannt.
- Die Mausinteraktion zeigt eine Hover-Vorschau und eine dauerhafte Auswahlmarkierung. Die Kantenlänge wird in Millimetern angezeigt.
- Die Trefferprüfung berücksichtigt die Sichtbarkeit. Verdeckte Rückkanten können nicht durch den Mesh-Körper hindurch ausgewählt werden.
- Escape beendet den Auswahlmodus, ohne die bereits ausgewählte Kante zu verlieren. Das Verlassen des Viewports entfernt nur die Hover-Vorschau.
- Die Auswahl verändert die Quellgeometrie nicht. Die Tests kontrollieren die unveränderten Ausgangsdaten, die Objektzuordnung und positive Kantenlängen.
- **Abnahmebelege für Commit `d66259ebe82266fd8a4321503d51a6020268b5a2`:**
  - SILMO-Code-Checks: Workflow `49111892938` erfolgreich.
  - Isolierter OCCT-Kern-Prototyp: Workflow `49111893011` erfolgreich.
  - Vollständiger Browser- und Offline-Paketlauf: Workflow `49111892904` erfolgreich. Isolierter Modelliertest, Chromium, Safari-kompatibles WebKit, Offline-Paketbau, Entpacken, lokaler Start und Chromium-Smoke-Test bestanden.
  - Alle drei Workflows liefen auf demselben Branch-Commit; sämtliche Jobs und Einzelschritte der abgeschlossenen Läufe waren erfolgreich.
- Dieses Paket zählt als eigener Punkt für die direkte Auswahl und Bearbeitung gewöhnlicher Mesh-Topologie. Es wird nicht mit der bereits gezählten nativen OCCT-Kantenauswahl doppelt gezählt.
- Kein Merge, keine Veröffentlichung und kein Deployment.

**Abnahmepaket: allgemeine Mesh-Feature-Kantenauswahl – 1,0 Punkt.**

**Fortschrittsstand: 18 von 100 Punkten = 18 %.** Die Erhöhung von 17 % auf 18 % beruht auf der implementierten und vollständig automatisiert abgenommenen allgemeinen Mesh-Feature-Kantenauswahl. Allgemeine Mesh-Flächenbearbeitung, weitere SketchUp-Kernwerkzeuge und die persönliche UI-Abnahme bleiben offen.



## Abnahmepaket: direkte Mesh-Dreiecksflächenauswahl – 13. Dezember 2026

- Gewöhnliche Three.js-Meshes und STL-artige Netze unterstützen jetzt eine direkte Auswahl einzelner Dreiecksflächen im 3D-Viewport. Diese Auswahl bleibt von der nativen OCCT-B-Rep-Flächenauswahl getrennt.
- Die Trefferprüfung verwendet den vordersten tatsächlichen Szenentreffer und ordnet Unter-Meshes dem ausgewählten SILMO-Objekt zu. Flächen anderer oder davorliegender Objekte werden nicht versehentlich ausgewählt.
- Beim Darüberfahren mit der Maus erscheint eine cyanfarbene Flächenvorschau. Ein Klick übernimmt genau das getroffene Dreieck und markiert es orange.
- Die ausgewählte Fläche wird mit Dreiecksindex, Vertex-Indizes, Flächennormale und berechneter Fläche in mm² dokumentiert.
- Das Overlay bleibt im lokalen Koordinatensystem des Quell-Meshes und folgt dadurch späteren Objekttransformationen. Das Hilfs-Overlay nimmt nicht an nachfolgenden Raycasts teil.
- Die Auswahl ist nicht destruktiv: Die Quellgeometrie bleibt unverändert. Escape beendet nur den Auswahlmodus und erhält die gewählte Fläche.
- Die Browser-Regression prüft indizierte und nicht-indizierte Geometrie, reale sichtbare Mausklicks, Hover- und Auswahl-Overlays, korrekte Objektzuordnung, positive Flächenwerte, unveränderte Geometriedaten und Escape-Verhalten.
- **Abnahmebelege für Code-Commit `d66259ebe82266fd8a4321503d51a6020268b5a2`:**
  - SILMO-Code-Checks: Workflow `49111892938` erfolgreich.
  - Isolierter OCCT-Kern-Prototyp: Workflow `49111893011` erfolgreich.
  - Vollständiger Browser- und Offline-Paketlauf: Workflow `49111892904` erfolgreich. Der enthaltene Modellier-Test prüft die Mesh-Flächenauswahl gemeinsam mit der Mesh-Kantenauswahl; Chromium, Safari-kompatibles WebKit und das Offline-Paket bestanden.
  - Die drei Abnahmeworkflows liefen auf demselben Code-Commit; sämtliche Jobs und Einzelschritte waren erfolgreich.
- Dieses Paket zählt nur die direkte Auswahl und Anzeige einer gewöhnlichen Mesh-Dreiecksfläche. Es behauptet noch keine Mesh-Flächenverschiebung, Extrusion, Topologieänderung oder allgemeine Mesh-Bearbeitung. Es wird nicht mit der nativen OCCT-Flächenauswahl und Push/Pull doppelt gezählt.
- Kein Merge, keine Veröffentlichung und kein Deployment.

**Abnahmepaket: direkte Mesh-Dreiecksflächenauswahl – 1,0 Punkt.**

**Fortschrittsstand: 19 von 100 Punkten = 19 %.** Die Erhöhung von 18 % auf 19 % beruht auf der bereits implementierten und vollständig automatisiert abgenommenen direkten Mesh-Flächenauswahl. Allgemeine Mesh-Flächenbearbeitung, weitere SketchUp-Kernwerkzeuge und die persönliche UI-Abnahme bleiben offen.

## Abnahmepaket: direkte Mesh-Eckpunktbearbeitung – 19. Dezember 2026

- Gewöhnliche Three.js-Meshes unterstützen jetzt die direkte Auswahl eines sichtbaren Eckpunkts im 3D-Viewport. Die Funktion ist getrennt von der nativen OCCT-B-Rep-Auswahl.
- Die ausgewählte Position kann numerisch entlang einer gewählten Weltachse verschoben werden. Die Regression prüft eine Verschiebung um exakt 1 mm entlang X.
- Zusammengehörige, deckungsgleiche Mesh-Vertices werden gemeinsam angepasst. Das ist insbesondere für nicht-indizierte STL-ähnliche Netze wichtig, bei denen eine geometrische Ecke mehrfach in den Positionsdaten vorkommen kann.
- Nicht zusammengehörige Vertices bleiben unverändert; die übrigen Koordinatenachsen bleiben unverändert.
- Undo und Redo stellen die vollständigen Positionsdaten exakt auf den Zustand vor bzw. nach der Änderung zurück.
- Der Test läuft in einem isolierten Browserkontext, verwendet einen echten sichtbaren Eckpunktklick und prüft Browserfehler.
- **Abnahmebelege für Code-Commit `ec1a6324e03ec4e70dbbdcd631550efc72aa1e2e`:**
  - SILMO-Code-Checks: Workflow `49596189687` erfolgreich.
  - Isolierter OCCT-Kern-Prototyp: Workflow `49596189678` erfolgreich.
  - Vollständiger Browser-Workflow: Workflow `49596189723` erfolgreich.
  - Der Mesh-Eckpunkt-Regressionstest wurde im Chromium- und im Safari-kompatiblen WebKit-Lauf tatsächlich ausgeführt. Beide Protokolle melden `SILMO-MESH-VERTEX-EDIT-REGRESSION_OK`; jeweils wurden drei zusammengehörige Vertices um 1 mm entlang X verschoben und Undo sowie Redo erfolgreich geprüft.
  - Der Browser-Workflow schloss ausserdem den isolierten SketchUp-Modelliertest, die übrigen Chromium-/WebKit-Interaktionen, den Bau des Offline-Pakets und dessen Start- und Chromium-Smoke-Test erfolgreich ab.
  - Der Offline-Smoke-Test bestätigte unter anderem den OCCT-WASM-Würfel mit 20 × 20 × 20 mm, 8000 mm³, sechs Flächen und zwölf Kanten sowie HTTP-403-Schutz für interne Dateien.
- Dieses Paket zählt die numerisch kontrollierte Mesh-Eckpunktbearbeitung einschliesslich gemeinsamer Vertices und Undo/Redo. Es behauptet keine vollständige Mesh-Topologiebearbeitung, keine B-Rep-Konvertierung und keine vollständige SketchUp-Funktionsgleichheit.
- Kein Merge, keine Veröffentlichung und kein Deployment.

**Abnahmepaket: direkte Mesh-Eckpunktbearbeitung – 1,0 Punkt.**

**Fortschrittsstand: 20 von 100 Punkten = 20 %.** Die Erhöhung von 19 % auf 20 % beruht auf der in Chromium und Safari-kompatiblem WebKit erfolgreich abgenommenen direkten Mesh-Eckpunktbearbeitung mit exakter numerischer Achsenverschiebung, gemeinsamer Anpassung deckungsgleicher Vertices sowie Undo/Redo. Weitere Mesh-Operationen, zahlreiche SketchUp-Kernwerkzeuge und die persönliche UI-Abnahme bleiben offen.
