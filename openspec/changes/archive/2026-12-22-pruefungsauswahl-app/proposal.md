## Why

Das Backend führt seit dem Change `pruefungsbestand-aus-raumplan` den aus dem
Raumplan abgeleiteten Prüfungsbestand und liefert ihn über
`/stundenplan/pruefungsplan` und `/stundenplan/pruefungsplan/stand` aus. In
der App fehlt der Gegenpart: Prüfungen lassen sich weder auswählen noch
anzeigen, und eine geänderte Prüfung fällt niemandem auf.

## What Changes

- Neuer Bildschirm „Prüfungen": Suche über Bezeichnung und Modulnummer, ohne
  Suchtext die Prüfungen zu den Veranstaltungen des eigenen Plans, Übernehmen
  und Entfernen. Der Unvollständigkeitshinweis mit Abdeckung und Messdatum ist
  bei vorhandenem Bestand immer sichtbar.
- Übernommene Prüfungen stehen als eigener Eintragstyp im persönlichen Plan,
  einmalig an ihrem Datum, mit Symbol, Text „Prüfung" und eigenem Rahmen.
- Zugang über das Verwaltungsblatt und im Termindetail offizieller Termine
  über „Prüfung anzeigen" (Zuordnung über die Modulnummer, INT-002 `courseId`).
- Abgleich bei geändertem Prüfungsbestand mit Hinweis in der Wochenansicht;
  der Plan wird nie selbsttätig geändert.
- In vorlesungsfreien Wochen bleiben Prüfungen sichtbar.
- Der Planungsvorschlag rechnet Prüfungen nicht als belegte Zeit.
- „Stundenplan leeren" entfernt Prüfungen mit.

### Nicht-Ziele

- Änderungen an Backend oder Vertrag.
- Push-Benachrichtigungen.
- iCal-Export der Prüfungen.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `schedule`: Auswahl, Kennzeichnung und Aktualisierungshinweis der Prüfungen,
  Prüfungen in vorlesungsfreien Wochen und im Planungsvorschlag.
- `data-and-storage`: „Stundenplan leeren" entfernt Prüfungen mit.

## Impact

- `app/src/areas/schedule/`: neuer Eintragstyp, Datenzugriff und reine Logik
  (`pruefungen.ts`), Abgleichsstand, Bildschirm, Hinweis, Anpassungen an
  Wochenansicht, Termindetail und Verwaltungsblatt.
- `app/app/(tabs)/(schedule)/pruefungen.tsx` samt Stack-Eintrag.
- `app/src/cache/ttl.ts`, `app/src/i18n/`.
