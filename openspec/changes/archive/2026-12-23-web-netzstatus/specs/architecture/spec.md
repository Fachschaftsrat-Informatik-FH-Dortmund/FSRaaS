## ADDED Requirements

### Requirement: Netzstatus im Web unter einem Unterpfad

Während die Oberfläche im Browser läuft, muss die App ihre Netzverbindung an der eigenen Startseite prüfen und nicht an der Wurzel des Hosts. Herkunft: NEU.

#### Scenario: Keine Seite an der Wurzel des Hosts
- **WHEN** die Oberfläche unter einem Unterpfad ausgeliefert wird und die Wurzel des Hosts mit 404 antwortet
- **THEN** gilt die App als verbunden und lädt ihre Daten
