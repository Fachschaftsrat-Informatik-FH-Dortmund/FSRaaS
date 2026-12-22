## Why

Das Backend nimmt Stundenplan- und Raumdaten an (Change `fbws-datenannahme`), aber
niemand liefert sie. Der Webservice des Fachbereichs ist nur im Hochschulnetz
erreichbar; ein kleiner Dienst dort soll ihn abrufen (ADR 0022).

## What Changes

- Neuer Abrufdienst: holt stündlich Stundenplan und Raumtermine und liefert sie an
  das Backend. Er öffnet keinen Port.
- Die Schnittstelle des Fachbereichs steht als INT-021 im Register.
- Bleiben Lieferungen aus, entsteht ein Issue im Repo.

### Nicht-Ziele

- Semestertermine und freie Tage aus dem FBWS.
- Automatische Auslieferung des Dienstes: Der Server ist von außen nicht erreichbar.

## Capabilities

### New Capabilities

- `fetch-service`: Abrufdienst in der Hochschule

### Modified Capabilities

- `integrations`, `backend-and-api`

## Impact

- `backend/src/Fb4.Abrufdienst` samt Tests, `deploy/abrufdienst/`,
  `.github/workflows/annahme-ueberwachung.yml`.
