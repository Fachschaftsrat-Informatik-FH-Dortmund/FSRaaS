## Why

Der Stundenplan-Webservice des Fachbereichs ist seit spätestens 2026-11-27 nicht mehr öffentlich abrufbar (Befund im Register, Capability `integrations`, INT-001, INT-002, INT-009). Die App zeigt den Ausfall nicht: Die Einrichtung meldet „keine Studiengänge verfügbar", weil die Rückfallliste leer ist; weitere Ansichten zeigen Leerzustände, eine endlose Ladeanzeige oder „0 von 0 Terminen". Das widerspricht der Regel „keine stillen Fehler" und den vier Zuständen je Ansicht.

## What Changes

- Einrichtung: Ist die Primärquelle nicht abrufbar und die Rückfallliste leer oder ebenfalls nicht abrufbar, erscheint der Fehler- bzw. Offline-Zustand mit Wiederholen statt des Leerzustands. Eine noch zwischengespeicherte Liste bleibt sichtbar, mit Hinweis auf ihr Alter.
- Modulauswahl, Planungsmodus, Gruppenkennungs-Schritt und Einblendung: Fehlt der Bestand des Lehrangebots, weil die Quelle nicht abrufbar ist, zeigen sie den Fehlerzustand mit Wiederholen.
- Bugfix ohne Delta: Der Altershinweis eines veralteten Stands erscheint auch dann, wenn die Ansicht leer ist (bestehendes Requirement „Alter eines veralteten Raumplan-Stands anzeigen", Capability `room-finder`).
- Bugfix ohne Delta: Der Übersetzungsschlüssel für die Fehlermeldung der Primärquelle fehlt in beiden Sprachen.
- Register: datierter Befund bei INT-001, INT-002 und INT-009 (direkt in `openspec/specs/integrations/spec.md`, kein Requirement ändert sich).

Roadmap: Nacharbeit zu den Schritten Stundenplan und Raumsuche aus `specs/product/roadmap.md`.

Bewusst weggelassen: eine neue Datenquelle oder ein Zugang zum Dienst (bei der Hochschul-IT angefragt, offen), eine Verlagerung der Abrufe ins Backend, Änderungen am Backend und an der Rückfallliste.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `schedule`: Das Requirement zur Rückfallliste regelt den Fall, dass auch sie nichts liefert; neu ist ein Requirement für den nicht abrufbaren Bestand des Lehrangebots.

## Impact

- App: `app/src/areas/schedule/` (Abfrage-Hooks, Einrichtung, Modulauswahl, Gruppenkennung, Planungsmodus, Wochenansicht), `app/src/ui/state/AsyncStates.tsx`, `app/src/i18n/`.
- Kein Vertrags-, Backend- oder Abhängigkeitswechsel. `app/src/areas/room-finder/` bleibt unberührt.
