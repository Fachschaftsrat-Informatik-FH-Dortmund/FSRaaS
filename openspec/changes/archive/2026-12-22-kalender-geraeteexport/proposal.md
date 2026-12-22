## Why

Die Android-Alt-App überträgt Termine unmittelbar in einen gewählten
Gerätekalender (AND-012). Die App bietet bisher nur die Kalenderdatei. Offen
war das Leserecht: Ohne es lässt sich der Zielkalender nicht auswählen, der
Bestand nannte die Berechtigung aber „ausschließlich schreibend". Entschieden
am 2026-12-22: Lesen ist erlaubt.

## What Changes

- „Stundenplan exportieren" bietet beide Wege an: Übertragen in einen Kalender
  des Geräts und Kalenderdatei. Terminarten und Zeitraum gelten für beide.
- Die Berechtigung wird erst mit „Kalender auswählen" angefragt, die Begründung
  steht darüber. Nach einer Ablehnung bleiben Systemeinstellungen und Datei.
- Eine erneute Übertragung ersetzt auf Wunsch die vorherige.
- Neue Abhängigkeit `expo-calendar`, Berechtigungen `READ_CALENDAR` und
  `WRITE_CALENDAR` (Android) sowie voller Kalenderzugriff (iOS).

### Nicht-Ziele

- Laufender Abgleich zwischen Plan und Kalender.
- Auswerten fremder Termine.
- Zugriff auf Erinnerungen (iOS); das Config-Plugin trägt ihn nicht ein.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `schedule`: Inhalt, Ersetzen und Fehlerverhalten der Übertragung.
- `settings`: Die Löschrückfrage nennt, dass übertragene Termine bleiben.

## Impact

- `app/src/areas/schedule/`: `ics.ts`, `kalenderEreignisse.ts`,
  `geraeteKalender.ts`, `ui/KalenderUebertragung.tsx`, `screens/ExportScreen.tsx`.
- `app/app.json`, `app/package.json`, `app/android/`, `app/ios/`, `app/src/i18n/`.
- `openspec/specs/security-and-privacy/spec.md`, `data-and-storage/spec.md`.
- Ein neuer Build der App ist nötig.
