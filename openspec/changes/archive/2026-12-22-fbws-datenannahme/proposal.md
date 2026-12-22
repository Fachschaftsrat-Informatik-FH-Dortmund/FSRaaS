## Why

App und Backend erreichen den Stundenplan-Webservice nicht mehr. Ein Abrufdienst in
der Hochschule soll die Daten liefern (ADR 0022). Dafür braucht das Backend eine
Annahme, und die App muss den Stundenplan vom Backend beziehen.

## What Changes

- Zwei Annahme-Endpunkte mit eigenem Schlüssel für Stundenplan und Raumplan.
- Das Backend liefert Studiengänge und Termine an Berechtigte aus.
- **BREAKING** `/stundenplan/studiengaenge` antwortet mit einem Objekt samt
  Stand-Alter statt mit der Rückfallliste; `/raumplan/termine` verliert den Filter
  `studiengang` und nennt `lehrende` statt `lecturerId`.
- Die eigenen Abrufe des Backends beim FBWS und die Rückfallliste entfallen.
- Die App spricht den FBWS nicht mehr an. Endpunktauswahl, Modulauswahl und
  Planungsmodus verlangen die Anmeldung, der persönliche Plan nicht.
- Die Ermittlung der Gruppenkennung über die Matrikelnummer entfällt.

### Nicht-Ziele

- Der Abrufdienst selbst.
- Semestertermine aus dem FBWS.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `backend-and-api`, `schedule`, `room-finder`, `architecture`, `integrations`

## Impact

- `openspec/specs/api-contract.yaml`, `backend/` (Migration), `app/src/areas/schedule`,
  `deploy/`.
