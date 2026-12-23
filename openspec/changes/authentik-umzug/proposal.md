## Why

Der Identitätsanbieter lief übergangsweise auf einer fremden Adresse, und die
Anmeldung über die Hochschule fehlte. Stundenplan- und Raumdaten setzen sie seit
ADR 0022 voraus: Nur sie belegt die Zugehörigkeit zum FB4.

## What Changes

- Authentik läuft unter `https://auth.fsrfb4.de`; App, Verwaltung und Backend
  melden dort an. Neuaufbau ohne Übernahme alter Konten.
- Anmeldung über die Hochschule als Quelle `microsoft`; die erste Anmeldung legt
  ein Konto mit der Gruppe `FB4-Studierende` an.
- Die Einrichtung von Authentik liegt als Blueprints unter `deploy/authentik/`.

### Nicht-Ziele

- Selbstregistrierung eigener Authentik-Konten: Der FSR legt sie im Einzelfall an.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `integrations`: INT-012 nennt Issuer, Redirect-Adresse und das Verhalten bei der
  ersten Anmeldung über die Hochschule.

## Impact

- `app/app.json` (`authIssuer`), `app/src/auth/oidc.ts` (Adressen der Anmeldung),
  `deploy/fsrfb4aas.env.example`, `deploy/README.md`.
- `deploy/authentik/blueprints/`.
- Alle müssen sich nach der Umstellung neu anmelden. Einträge im
  Verwaltungsprotokoll behalten die Konto-Kennungen der alten Instanz.
