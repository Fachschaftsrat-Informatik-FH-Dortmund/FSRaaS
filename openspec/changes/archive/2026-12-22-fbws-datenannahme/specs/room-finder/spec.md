## MODIFIED Requirements

### Requirement: Raumtermine über den Backend-Zwischenspeicher beziehen

Das System muss die Raumtermine (INT-009) über den Zwischenspeicher des Backends (INT-008) beziehen und darf den Dienst der Hochschule nicht selbst abfragen. Den Zwischenspeicher füllt ein Abrufdienst in der Hochschule. Herkunft: Recherche: alte apps/android-fb4, retrofit/TimetableApi.java, 2026-08-25; Bezug geändert im Change `fbws-datenannahme`, 2026-12-22 (ADR 0022; vormals RAUM-F-045).

#### Scenario: Raumtermine aus dem Zwischenspeicher
- **WHEN** die App Raumtermine anfragt
- **THEN** bezieht sie diese aus dem Zwischenspeicher des Backends, nicht durch eigene Abfragen gegen den FBWS
