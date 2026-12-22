## MODIFIED Requirements

### Requirement: Alle lokalen Daten löschen

Das System muss eine Aktion „Alle lokalen Daten löschen" mit vorheriger Bestätigung bereitstellen. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/more/screens/settings_page.dart:37 (vormals SET-F-070).

#### Scenario: Löschung mit Bestätigung
- **WHEN** die Nutzerin „Alle lokalen Daten löschen" auslöst und bestätigt
- **THEN** entfernt das System alle in Capability `data-and-storage` Abschnitt 2 gelisteten lokalen Datenklassen

#### Scenario: Rückfrage nennt den Verlust
- **WHEN** die Nutzerin die Aktion auslöst
- **THEN** nennt die Rückfrage, was verloren geht: Stundenplan samt eigener Termine und Prüfungen, Semesterticket, Einstellungen, angepinnte Meldungen, Einwilligung und Anmeldung, sowie dass Daten auf dem Server und in den Gerätekalender übertragene Termine bestehen bleiben

#### Scenario: Abbruch
- **WHEN** die Nutzerin die Rückfrage abbricht
- **THEN** bleibt der gesamte lokale Bestand unverändert
