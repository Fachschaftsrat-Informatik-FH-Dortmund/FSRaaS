## MODIFIED Requirements

### Requirement: Hinweis auf Neuanlage beim ersten Start

Wenn die App zum ersten Mal gestartet wird, muss das System einen Hinweis anzeigen, dass Stundenplan und Semesterticket neu angelegt werden müssen. Der Hinweis ist abweisbar, erscheint nach der Entscheidung zur Datenschutzerklärung und nie zugleich mit ihr, und nach dem Abweisen nicht erneut. Installationen mit bereits gespeicherter Entscheidung und die Weboberfläche zeigen ihn nicht. Herkunft: NEU (vormals DATA-F-140).

#### Scenario: Erster Start
- **WHEN** die App zum ersten Mal gestartet wird
- **THEN** zeigt sie einen Hinweis, dass Stundenplan und Semesterticket neu angelegt werden müssen

#### Scenario: Hinweis abgewiesen
- **WHEN** die Nutzerin den Hinweis abweist
- **THEN** erscheint er bei späteren Starts nicht mehr

#### Scenario: Bestehende Installation
- **WHEN** die App bereits eine Entscheidung zur Datenschutzerklärung gespeichert hat
- **THEN** zeigt sie den Hinweis nicht

#### Scenario: Nach dem Löschen aller Daten
- **WHEN** die Nutzerin „Alle lokalen Daten löschen" ausgeführt hat
- **THEN** gilt der nächste Start wieder als erster Start
