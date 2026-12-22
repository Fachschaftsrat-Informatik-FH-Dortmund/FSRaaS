## Context

Behebung belegter Fehler mit möglichst kleinem Eingriff.

## Goals / Non-Goals

**Goals:** kein Verlust von Eingaben, keine stillen Ersatzwerte.

**Non-Goals:** siehe `proposal.md`.

## Decisions

### D1 — Sitzung im Ref

`getAccessToken` liest die Sitzung aus einem Ref, das `persist` synchron setzt.
Ein Erneuerungsergebnis wird verworfen, wenn die Sitzung inzwischen eine andere
ist.

### D2 — Nur `invalid_grant` beendet die Sitzung

`expo-auth-session` meldet Fehlerantworten des Token-Endpunkts als `TokenError`
mit dem OAuth-Code in `code`. Alles andere wird als wiederholbarer `AppError`
weitergereicht.

### D3 — Veröffentlichte Meldung in einem Schritt

Bei einer veröffentlichten Meldung macht schon das Speichern die Änderung
sichtbar. Ein folgender Aufruf zum Veröffentlichen ändert nichts und entfällt,
damit sein Scheitern nicht als „nicht veröffentlicht" erscheint.

### D4 — Rohtext in den Zahlenfeldern

Die Editoren führen Zahlen als Text und wandeln sie beim Speichern
(`areas/admin/zahl.ts`). Untergrenze 0 gilt nur für Laufwege, weil die
Nähe-Suche negative Gewichte übergeht. Für Reihenfolge und Bildausschnitt nennen
Vertrag und Backend nur den Typ.

### D5 — Gemerkt wird nur ein abweichender Tag

Die Mensa-Ansicht speichert `null` für „heute". Den Datumswechsel erkennt
`useHeute` über `AppState` und einen Minutentakt.

### D6 — Bezugszeitpunkt im Backend

Für Besetzt-Meldungen gilt der spätere von angefragtem Zeitpunkt und jetzt.
Termine bleiben beim angefragten Zeitpunkt.

## Risks / Trade-offs

- Eine Erneuerung ohne Netz wird bei jeder Anfrage neu versucht.
- Geht die Antwort eines gelungenen Veröffentlichens verloren, meldet der zweite
  Versuch einen veralteten Stand; das Nachladen zeigt die Veröffentlichung.
