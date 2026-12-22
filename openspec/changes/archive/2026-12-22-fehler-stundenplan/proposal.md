## Why

Fünf belegte Fehler im Stundenplan:

- „Anstelle des eigenen Termins" entfernt bei einem Modul ohne Kennung die
  Termine derselben Art aus allen Modulen ohne Kennung.
- Ab- und Wiederanwählen eines gespeicherten Termins im Planungsmodus ersetzt
  ihn durch einen neuen Eintrag; Farbe, Pin, Zeitraum, Deaktivierung und
  angenommene Konflikte gehen beim Sichern verloren.
- Der Hinweis bei Semesterwechsel erscheint nie, weil kein Ausgangsstand
  geschrieben wird.
- Die Konfliktprüfung im Planungsmodus übersieht eigene Termine.
- Das Termindetail meldet Termine an verschiedenen Daten als Konflikt.

## What Changes

- Modulvergleich beim Ersetzen über `courseId`, ersatzweise den Namen.
- Wiederanwählen stellt den gespeicherten Eintrag wieder her.
- Die erste erfolgreich geladene Endpunktliste wird als Stand gemerkt.
- Die Konfliktprüfung bezieht den übrigen gesicherten Plan ein.
- Ein Konflikt setzt überschneidende Gültigkeitszeiträume voraus.

### Nicht-Ziele

- Verhalten von „Anstelle" bei mehreren eigenen Terminen derselben Art eines
  Moduls: Sie werden wie bisher alle ersetzt.
- Konfliktvermerke beim Vorschlag und bei der Vorbelegung.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `schedule`: Ersetzen ohne Modulkennung, Wiederanwählen, erster
  Semesterstand, Bezugsgröße der Konfliktprüfung, Konflikt je Datum.
