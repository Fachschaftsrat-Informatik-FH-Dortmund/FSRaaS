## Why

Im Planungsmodus belegt das System Veranstaltungsarten mit genau einem Gruppen-Slot beim Öffnen selbsttätig vor (Requirement „Vorbelegung eindeutiger Veranstaltungen"). Bislang fehlt dabei jeder sichtbare Hinweis, sodass Studierende nicht erkennen können, warum bereits Termine markiert sind und ungesicherte Änderungen vorliegen (Issue #122).

## What Changes

- Sobald das Öffnen des Planungsmodus mindestens einen Termin selbsttätig vorbelegt, zeigt der Planungsmodus einen schließbaren Hinweis über der Liste bzw. Zeitachse an, der die Anzahl der automatisch gewählten Termine und den Grund nennt (nur ein Termin für diese Veranstaltungsart).
- Wurden keine Termine automatisch vorbelegt (etwa weil sie bereits gespeichert sind oder jede Veranstaltungsart mehrere Slots hat), erscheint kein Hinweis.
- Das Schließen des Hinweises blendet ihn aus, ohne die vorbelegten Termine abzuwählen.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `schedule`: Ergänzt das Requirement „Hinweis auf automatisch vorbelegte Termine" zu Issue #122.

## Impact

**Roadmap:** Schritt 5 (Stundenplan), Etappe 5 (Planungsmodus) — Nacharbeit aus Issue #122.

**Betroffener Code:**
- `app/src/areas/schedule/screens/PlanungScreen.tsx`
- `app/src/areas/schedule/screens/PlanungScreen.test.tsx`
- `app/src/i18n/de.json`, `app/src/i18n/en.json`
