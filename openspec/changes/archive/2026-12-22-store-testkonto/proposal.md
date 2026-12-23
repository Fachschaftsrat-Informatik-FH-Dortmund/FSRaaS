# Testkonto mit Beispieldaten für die Store-Prüfung

## Why

Apple und Google prüfen auch Funktionen hinter einer Anmeldung und verlangen dafür einen Zugang. Die Prüfenden haben kein FB4-Konto, und echte Stundenplan- und Raumdaten dürfen sie nicht sehen. ADR 0022 sieht dafür ein Testkonto vor, das ausschließlich erfundene Beispieldaten sieht.

## What Changes

- Konten der Authentik-Gruppe `Store-Pruefung` erhalten auf den geschützten Lese-Endpunkten erfundene Beispieldaten statt des Bestands.
- Ihre Besetzt-Meldungen werden bestätigt, aber nicht gespeichert.
- Die Gruppe hebt jede andere Berechtigung auf, auch die Verwaltungsrollen.
- Die App behandelt das Konto wie ein berechtigtes.

## Capabilities

### Modified Capabilities

- `identity-and-moderation`: neue Kontoart „Testkonto der Store-Prüfung"
- `backend-and-api`: Beispieldaten statt Bestand

## Impact

- Backend: `AuthSetup`, neue Middleware vor der Autorisierung, keine Migration, keine Vertragsänderung
- App: Auswertung der Gruppen
- Betrieb: Gruppe und Konto legt der FSR vor der Einreichung in Authentik an (`deploy/README.md` 2.11)
