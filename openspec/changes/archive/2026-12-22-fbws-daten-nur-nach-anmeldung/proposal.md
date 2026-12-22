## Why

Der Fachbereich gibt Stundenplan- und Raumdaten nicht mehr offen heraus
(ADR 0022). Unser Backend würde sie ohne Anmeldung weiterreichen, sobald es sie
wieder bezieht. Der Schutz muss deshalb stehen, bevor neue Daten eintreffen.

## What Changes

- **BREAKING** Raumliste, Laufwege, Raumbelegung, Raumplan-Termine,
  Besetzt-Meldungen, Studiengänge und Prüfungsplan verlangen ein Zugriffstoken
  mit der Berechtigung „FB4-Angehörige".
- **BREAKING** `/stammdaten` enthält die Raumliste nicht mehr.
- Raumsuche und Prüfungsauswahl nennen ohne Anmeldung den Grund und bieten die
  Anmeldung an. Bereits übernommene Prüfungen bleiben im Stundenplan.

### Nicht-Ziele

- Stundenplan über das Backend und Abrufdienst im Hochschulnetz: eigene Changes.
- Testkonto für die App Stores.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `identity-and-moderation`: Berechtigung „FB4-Angehörige".
- `backend-and-api`: Zugriffsschutz, Prüfungsbestand, Laufwege, Cache, Raten.
- `room-finder`: Anmeldung, Besetzt-Meldung, Laufwege.
- `schedule`: Prüfungsauswahl nur nach Anmeldung.
- `security-and-privacy`: kein Festhalten der Abrufe.

## Impact

- `openspec/specs/api-contract.yaml`, `backend/`, `app/src/net`, `app/src/auth`,
  `app/src/areas/room-finder`, `app/src/areas/schedule`, `deploy/`.
