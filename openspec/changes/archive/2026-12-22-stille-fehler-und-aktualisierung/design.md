## Context

`planStore.ts` prüft jeden Eintrag einzeln und hält nur die lesbaren im
Arbeitsspeicher. Jeder Schreibvorgang ersetzt den gespeicherten Bestand.

## Goals / Non-Goals

**Goals:** Kein Schreibvorgang vernichtet ungelesene Daten; jede Rückmeldung ist
auf allen Plattformen sichtbar.

**Non-Goals:** siehe `proposal.md`.

## Decisions

### D1 — Sicherung unter eigenem Schlüssel

`fb4:scheduleEntriesSicherung` hält eine Liste `{roh, ganzerBestand,
bestaetigt}`. Sie wird nur ergänzt, doppelte Rohtexte entfallen. Ist eine
vorhandene Sicherung selbst nicht lesbar, wird ihr Rohtext als Eintrag
übernommen. Gesichert wird beim Laden und vor dem ersten Schreiben; scheitert
die Sicherung, unterbleibt der Schreibvorgang, und der nächste versucht es
erneut. Scheiterte das Lesen beim Start, wird der ganze Bestand gesichert.
`kv.ts` erhält dafür `readRaw`, das den Text unverändert liefert und Lesefehler
weiterreicht. Das Präfix `fb4:` sorgt dafür, dass „Alle lokalen Daten löschen"
die Sicherung erfasst.

### D2 — Hinweis aus der Sicherung, nicht aus dem Ladevorgang

Der Hinweis zählt die unbestätigten Einträge der Sicherung. Er bleibt damit
bestehen, auch wenn der Hauptbestand inzwischen überschrieben wurde, und
erscheint nach „Verstanden" für dieselben Einträge nicht wieder. Ist der ganze
Bestand nicht lesbar, gibt es keine Zahl; der Hinweis sagt das.

### D3 — Leeren und Zurücksetzen

Die Sicherung wird nur verworfen, wenn die Nutzerin auch die eigenen Termine
mitentfernt. Ein nicht lesbarer Eintrag kann ein eigener Termin sein, und diese
Zusatzfrage ist mit „nein" vorbelegt.

### D4 — Rückmeldungen

Rückfragen und der Berechtigungshinweis nutzen `ConfirmDialog`. Erfolg und
Fehler stehen als Text im Bildschirm (`areas/admin/ui/Meldung.tsx`, aus dem
Meldungseditor herausgezogen).

### D5 — Aktualisieren

`ui/aktualisieren.tsx` hält den Anzeigerzustand für die Geste; er ist vom
Abrufzustand der Abfragen getrennt, damit automatisches Nachladen ihn nicht
zeigt. Ohne Netz bleibt er aus, weil ein pausierter Abruf nie endet. Weil die
Geste im Web-Export nicht existiert und in Leer- und Fehlerzuständen nicht
greift, steht daneben die Aktion „Aktualisieren" am Listenende und im
Leerzustand.
