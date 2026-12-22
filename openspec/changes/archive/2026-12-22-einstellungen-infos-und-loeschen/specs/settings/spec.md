## MODIFIED Requirements

### Requirement: Ferngepflegte Liste externer Links und Downloads

Das System muss eine Liste externer Links und Downloads anzeigen, die serverseitig gepflegt wird. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/more/screens/links_downloads_page.dart (vormals SET-F-120). Die Flutter-Alt-App hinterlegt zehn Links fest im Quellcode (L-073); die ferngepflegte Variante der Android-Alt-App wird übernommen, damit ein geänderter Link kein App-Update erfordert. Pflege über Capability `admin`, Auslieferung über API-F-230 in Capability `backend-and-api`. Entschieden 2026-12-22: eigener Eintrag „Links und Downloads" unter „Mehr"; gruppiert nach der Gruppe des Eintrags, innerhalb der Gruppe nach dessen Reihenfolge, Einträge ohne Gruppe zuletzt; geöffnet werden ausschließlich https-Adressen (SEC-N-030).

#### Scenario: Geänderter Link ohne App-Update
- **WHEN** der FSR einen Link in der Verwaltungsoberfläche ändert
- **THEN** zeigt die App den geänderten Link, ohne dass ein App-Update nötig ist

#### Scenario: Gruppierung und Reihenfolge
- **WHEN** die Liste Einträge mehrerer Gruppen und Einträge ohne Gruppe enthält
- **THEN** zeigt das System sie nach Gruppe gegliedert, innerhalb der Gruppe nach Reihenfolge sortiert, die Einträge ohne Gruppe zuletzt

#### Scenario: Keine Links gepflegt
- **WHEN** das Backend eine leere Liste liefert
- **THEN** zeigt das System einen Leerzustand mit Handlungsweg

#### Scenario: Adresse ohne https
- **WHEN** ein Eintrag eine Adresse ohne https trägt
- **THEN** zeigt das System ihn mit Kennzeichnung an, öffnet ihn nicht und protokolliert den Befund

#### Scenario: Öffnen schlägt fehl
- **WHEN** das Betriebssystem eine Adresse nicht öffnen kann
- **THEN** meldet das System den Fehler sichtbar

#### Scenario: Backend nicht erreichbar
- **WHEN** das Backend nicht erreichbar ist und weder ein Zwischenspeicher noch Links im mitgelieferten Ausgangsbestand vorliegen
- **THEN** zeigt das System den Offline- bzw. Fehlerzustand mit Wiederholen-Option statt eines Leerzustands

### Requirement: Version und Build-Nummer aus dem Build

Das System muss die Anzeigeversion und die Build-Nummer der laufenden App anzeigen, aus dem Build gelesen. Herkunft: Alt: bewusst verworfen (vormals SET-F-130). Die Flutter-Alt-App zeigt eine fest einprogrammierte Versionsnummer (`more_list_page.dart:157`, M-006), die von der installierten Version abweichen kann; Capability `non-functional` (NFR-N-230) verlangt eindeutige Zuordenbarkeit eines Fehlerberichts zu einer Quellcode-Version.

#### Scenario: Angezeigte Version stimmt mit Build überein
- **WHEN** die Angaben zur App geöffnet werden
- **THEN** stimmt die angezeigte Version mit der installierten Build-Nummer überein

#### Scenario: Kein installierter Build
- **WHEN** eine Angabe nicht vom installierten Build geliefert wird, etwa im Web
- **THEN** zeigt das System an ihrer Stelle „nicht verfügbar"

### Requirement: Übersicht der verwendeten Open-Source-Bibliotheken

Das System muss eine Übersicht der verwendeten Open-Source-Bibliotheken mit Lizenzhinweisen bereitstellen. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/more/screens/licenses_page.dart (vormals SET-F-080). Entschieden 2026-12-22: Die Liste wird zur Entwicklungszeit aus dem Lockfile der Laufzeitabhängigkeiten erzeugt und nennt je Paket Name, Lizenzkennung und Lizenztext, ohne Fassung.

#### Scenario: Lizenzübersicht öffnen
- **WHEN** die Nutzerin die Lizenzübersicht öffnet
- **THEN** listet das System die verwendeten Open-Source-Bibliotheken mit ihren Lizenzhinweisen

#### Scenario: Paket ohne Lizenztext
- **WHEN** ein Paket keinen Lizenztext mitliefert
- **THEN** zeigt das System die Lizenzkennung mit dem Hinweis, dass kein Lizenztext enthalten ist

#### Scenario: Liste veraltet
- **WHEN** dem Lockfile ein Paket hinzugefügt oder entnommen wurde, ohne die Liste neu zu erzeugen
- **THEN** schlägt die Prüfung fehl und nennt den Befehl zum Erneuern

### Requirement: Datenschutzerklärung und Einwilligungsstatus anzeigen

Das System muss die aktuelle Datenschutzerklärung sowie den Zeitpunkt und die Version der zuletzt erteilten Einwilligung anzeigen. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/more/screens/privacy_page.dart (vormals SET-F-060).

#### Scenario: Einwilligungsstatus einsehen
- **WHEN** die Nutzerin den Datenschutzbereich der Einstellungen öffnet
- **THEN** zeigt das System Zeitpunkt und Version der zuletzt erteilten Einwilligung an

#### Scenario: Keine Einwilligung erteilt
- **WHEN** keine Einwilligung vorliegt
- **THEN** sagt das System das und bietet weiterhin den Verweis auf die Datenschutzerklärung an

### Requirement: Alle lokalen Daten löschen

Das System muss eine Aktion „Alle lokalen Daten löschen" mit vorheriger Bestätigung bereitstellen. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/more/screens/settings_page.dart:37 (vormals SET-F-070).

#### Scenario: Löschung mit Bestätigung
- **WHEN** die Nutzerin „Alle lokalen Daten löschen" auslöst und bestätigt
- **THEN** entfernt das System alle in Capability `data-and-storage` Abschnitt 2 gelisteten lokalen Datenklassen

#### Scenario: Rückfrage nennt den Verlust
- **WHEN** die Nutzerin die Aktion auslöst
- **THEN** nennt die Rückfrage, was verloren geht: Stundenplan samt eigener Termine und Prüfungen, Semesterticket, Einstellungen, angepinnte Meldungen, Einwilligung und Anmeldung

#### Scenario: Abbruch
- **WHEN** die Nutzerin die Rückfrage abbricht
- **THEN** bleibt der gesamte lokale Bestand unverändert
