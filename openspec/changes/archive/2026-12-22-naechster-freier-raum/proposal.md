## Why

Roadmap-Schritt 6 (Raumsuche) liefert bisher alle freien Räume nach Kennung
sortiert. Wer vor einem besetzten Raum steht, will aber wissen, welcher freie
Raum am nächsten liegt. Die Requirements „Referenzraum-Eingabe" und
„Nächstgelegenen freien Raum ermitteln" stehen seit der Migration in der
Capability `room-finder`; die Laufwege dafür pflegt die Verwaltung bereits
(`/verwaltung/laufwege`). Es fehlt der Weg dieser Daten zur App und die Suche
selbst. Damit ist dies der letzte Raumsuche-Schnitt aus Schritt 6.

## What Changes

- **Kontofreier Lese-Endpunkt `GET /v1/raeume/laufwege`.** Die Laufwege sind
  bisher nur für die Rolle FSR-Redaktion lesbar. Vertrag 0.10.0 → 0.11.0.
- **Referenzraum-Eingabe** in der Sicht „Freie Räume": Raumkennung eingeben,
  jederzeit wieder entfernen.
- **Nähe-Suche**: Mit Referenzraum ist die Ergebnisliste nach Fußweg geordnet.
  Der Fußweg ist der kürzeste Weg im Laufwege-Graphen, die nächstgelegenen
  freien Räume sind gekennzeichnet, jede Zeile nennt die Minuten. Zeitraum,
  Größenklasse und E-Key-Filter gelten weiter.
- **Rückfall auf die allgemeine Suche**, wenn zum Referenzraum keine Laufwege
  erfasst sind oder kein freier Raum erreichbar ist.

### Nicht-Ziele

- Stundenplan-Raumabgleich (SCHED-F-410 bis SCHED-F-450): ebenfalls Teil von
  Schritt 6, zurückgestellt, solange der FBWS ausfällt.
- Änderungen an der Laufwege-Pflege (`/verwaltung/laufwege`), auch keine neue
  Prüfung der Gewichte beim Speichern.
- GPS oder WLAN-Ortung (bewusst verworfen, siehe Capability `room-finder`).
- Wegbeschreibung im Gebäude: Die App nennt die Minuten, nicht die Strecke.
- Ratenbegrenzung und HTTP-Cache-Header kontofreier Lesepfade (eigener
  API-Härtungs-Schnitt laut Roadmap).

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `room-finder`: Berechnung des Fußwegs, Ordnung und Kennzeichnung der
  Ergebnisse, Rückfall auf die allgemeine Suche, Bezug der Laufwege.
- `backend-and-api`: kontofreie Auslieferung der Laufwege.

## Impact

- `openspec/specs/api-contract.yaml`: neuer Pfad `/raeume/laufwege`,
  Fassung 0.11.0.
- Backend: ein `MapGet` in `Endpoints/PublicEndpoints.cs`; keine Migration.
- App: `areas/room-finder/` (neue reine Logik, Abfrage, Sicht „Freie Räume"),
  Texte de/en.
- Keine neuen Abhängigkeiten, kein Fremdsystem berührt. INT-009 ist derzeit
  nicht erreichbar; geprüft wird gegen Testdaten, nicht live.
