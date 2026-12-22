## Why

Studierende wollen den in der App zusammengestellten Stundenplan in einem
Kalenderprogramm ihrer Wahl nutzen. Der Bestand fordert dafür einen lokalen
Datei-Export (.ics) mit Wahl der Terminarten und vorbelegtem Zeitraum; in der
App fehlt er.

## What Changes

- Neuer Bildschirm „Stundenplan exportieren", erreichbar über das
  Verwaltungsblatt: drei Terminarten, Von und Bis, Zahl der enthaltenen
  Termine, Hinweis auf die fehlende Aktualisierung.
- Die App erzeugt die Datei selbst (RFC 5545) und reicht sie über das
  Teilen-Blatt des Systems weiter.
- Neue Abhängigkeit `expo-sharing` (ohne Berechtigung, ohne Config-Plugin).
- Verarbeitungsverzeichnis: Zeile zur Weitergabe der Exportdatei.

### Nicht-Ziele

- Übertragen in den Gerätekalender: Die Requirements „Kalenderexport in
  Gerätekalender" und „Gleichrangiger Datei-Export und Verhalten bei
  verweigerter Berechtigung" bleiben unverändert und unumgesetzt. Die App
  fragt keine Kalenderberechtigung an und zeigt dafür keinen Bedienweg.
- Abonnierbarer Kalender-Link (ausgeschlossen, API-F-100).

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `schedule`: Inhalt und Weitergabe der Exportdatei, Auswahl der Terminarten,
  Vorbelegung des Zeitraums.

## Impact

- `app/src/areas/schedule/`: `ics.ts`, `exportDatei.ts`,
  `screens/ExportScreen.tsx`, Verwaltungsblatt.
- `app/app/(tabs)/(schedule)/export.tsx` samt Stack-Eintrag.
- `app/package.json`, `app/package-lock.json`, `app/src/i18n/`.
- `openspec/specs/security-and-privacy/spec.md`: Verarbeitungsverzeichnis.
