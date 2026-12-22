## Why

Drei Restpunkte aus dem Abgleich zu Issue #62 (Kommentar vom 2026-11-26):

- Bei einem **einmaligen** eigenen Termin blieb der Wochentag frei wählbar. Widersprach er dem Datum, erschien der Termin in keiner Woche.
- Die Unterscheidung abgeleiteter Angaben von Quelldaten war nur im Planungsmodus umgesetzt, nicht in Wochenansicht und Termindetail.
- Eine Ansichtseinstellung oder ein Blättern vor dem Ladeende wurde vom nachlaufenden Laden überschrieben.

## What Changes

- Der Wochentag eines einmaligen eigenen Termins folgt aus seinem Datum: im Editor (Feld ausgeblendet), beim Einschränken auf einen Tag im Termindetail und beim Laden bereits gespeicherter Einträge.
- Wochenansicht und Termindetail führen die Schlüsse der App mit Symbol in einer eigenen Zeile; Zeile und Symbole teilen sich alle drei Ansichten. In zu kleinen Zeitachsen-Kacheln steht nur das Symbol neben der Uhrzeit, der Vorlesetext trägt den Text. Setzt das bestehende Requirement „Unterscheidung abgeleiteter Angaben von Quelldaten" (`ux-and-theming`) um, ohne Delta.
- Frühe Änderungen an Ansichtseinstellungen und Ansichtsstand bleiben erhalten; die übrigen Werte kommen aus dem Speicher. Fehlerbehebung an bestehendem Verhalten, ohne Delta.
- Dasselbe gilt für die Planungseinstellungen. Der Editor löscht beim Bearbeiten eines wöchentlichen eigenen Termins nicht länger den im Termindetail gesetzten Gültigkeitszeitraum (Requirement „Gültigkeitszeitraum je Eintrag änderbar", ohne Delta).

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `schedule`: „Wiederkehrend oder einmalig bei eigenen Terminen" regelt den Wochentag einmaliger Einträge.

## Impact

**Roadmap:** Schritt 5 (Stundenplan), Nacharbeit zu Issue #62.

**Betroffener Code:** `app/src/areas/schedule/` (`planStore.ts`, `ansichtEinstellungen.ts`, `screens/`, `ui/SchlussZeile.tsx`) samt Tests.
