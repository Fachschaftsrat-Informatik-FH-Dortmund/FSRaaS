## 1. Vertrag und Backend

- [x] 1.1 `GET /raeume/laufwege` in `api-contract.yaml` beschreiben, Fassung 0.11.0; prüfen mit `node tools/contract-codegen/src/generate.mjs`
- [x] 1.2 `GET /v1/raeume/laufwege` in `PublicEndpoints.cs`; Tests „Kontofreie Auslieferung der Laufwege" in `Fb4.Backend.Tests`, `dotnet test` grün

## 2. Reine Logik und Datenzugriff der App

- [x] 2.1 `room-finder/laufwege.ts`: Fußweg als kürzester Weg, Ordnung der freien Räume; Tests „Fußweg als kürzester Weg im Laufwege-Graphen", „Nähe-Suche nach Fußweg ordnen"
- [x] 2.2 `room-finder/api.ts`: `useLaufwege(aktiv)` mit Stammdaten-Gültigkeit; Test „Laufwege über das eigene Backend beziehen"

## 3. Oberfläche

- [x] 3.1 Referenzraum-Eingabe und -Entfernen in der Sicht „Freie Räume"; Komponententests „Referenzraum-Eingabe", „Referenzraum entfernen"
- [x] 3.2 Ergebnisliste mit Fußweg und Kennzeichnung „Nächstgelegen"; Komponententest „Nächstgelegenen freien Raum ermitteln"
- [x] 3.3 Zustände ohne Laufwege-Daten, ohne erreichbaren Raum, Anzahl ohne Fußweg, Ladefehler; Komponententests „Nächstgelegenen freien Raum ermitteln", „Rückfall auf die allgemeine Suche in der Nähe-Suche", „Laufwege über das eigene Backend beziehen"
- [x] 3.4 Texte de/en; `parity.test.ts` grün

## 4. Prüfungen und Abschluss

- [x] 4.1 `dotnet test`, `npx jest`, `npx tsc --noEmit` (nach contract-codegen), `npm run lint`, `node tools/spec-check/src/cli.js`, `openspec validate naechster-freier-raum` grün
- [ ] 4.2 Geräteabnahme der Nähe-Suche gegen das laufende Backend mit echtem Raumplan und gepflegten Laufwegen (Prüfprotokoll unter `specs/pruefprotokolle/`)
