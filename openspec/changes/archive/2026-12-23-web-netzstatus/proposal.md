## Why

Die Verwaltungsoberfläche hält sich dauerhaft für offline und pausiert ihre Abfragen; die Rollenliste lädt ohne Ende. Die Erreichbarkeitsprüfung fragt im Web die Wurzel des Hosts ab. Ausgeliefert wird die Oberfläche aber unter `/admin/`, an der Wurzel liegt keine Seite. Aufgefallen beim Test der Anmeldung am 2026-12-23.

## What Changes

- Die Oberfläche im Browser prüft ihre Verbindung an der eigenen Startseite.
- Die App auf dem Gerät bleibt unverändert.

## Capabilities

### Modified Capabilities

- `architecture`: neues Requirement „Netzstatus im Web unter einem Unterpfad".

## Impact

`app/src/state/queryClient.ts`
