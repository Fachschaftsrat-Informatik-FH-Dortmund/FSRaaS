## Why

Belegte Fehler in Anmeldung, Verwaltung, Mensa und Raumsuche:

- Jeder Fehler der Token-Erneuerung meldet ab; ungespeicherter Text geht verloren.
  Aufeinanderfolgende Anfragen verwenden ein verbrauchtes Refresh-Token.
- Scheitert nach dem Speichern das Veröffentlichen, legt der zweite Versuch einen
  zweiten Entwurf an oder meldet eine fremde Änderung.
- Zahlenfelder parsen je Tastendruck: „1,5" wird 15, ein leeres Feld 0.
- Wischen rechnet mit dem ersten Datum, „heute" bleibt über Nacht stehen, ein
  Teilausfall erscheint als „kein Speiseplan", der Lieblingsgericht-Abgleich
  rechnet in UTC.
- Die Freie-Raum-Suche zählt Besetzt-Meldungen nach ihrem Beginn nicht.

## What Changes

- Abmeldung nur bei `invalid_grant` oder fehlendem Refresh-Token.
- Zwischenstand nach dem Speichern übernehmen, eigener Fehlertext.
- Zahlenfelder halten den Rohtext und prüfen beim Speichern.
- Mensa: aktuelles Datum, Datumswechsel, Fehler je Mensa, Ortszeit.
- Backend: Bezugszeitpunkt der Besetzt-Meldungen.

### Nicht-Ziele

- Zeitgrenze für die Token-Erneuerung.
- Neue Wertgrenzen im Vertrag.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `identity-and-moderation`: gescheiterte Erneuerung, Abmelden während der Erneuerung.
- `admin`: Teilerfolg beim Veröffentlichen, Zahlenfelder.
- `canteen`: Wischen, Datumswechsel, Teilausfall, Ortszeit.
- `room-finder`: Bezugszeitpunkt der Besetzt-Meldungen.
