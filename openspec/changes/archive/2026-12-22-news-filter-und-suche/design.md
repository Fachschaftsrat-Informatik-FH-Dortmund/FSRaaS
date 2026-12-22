## Context

Die Meldungsliste liegt seitenweise geladen auf dem Gerät (`useMeldungen`),
angepinnte Meldungen zusätzlich als lokale Kopie. Filter und Suche arbeiten nur
darauf. React Native kann eine laufende `RegExp`-Auswertung nicht abbrechen und
hat ohne zusätzliche Bibliothek keinen zweiten JavaScript-Strang.

## Goals / Non-Goals

**Goals:** Filter und Suche ohne Netzabruf; kein Ausdruck der Nutzerin kann die
Oberfläche einfrieren; kein Zustand sieht aus wie ein anderer (leerer Bestand,
keine Treffer, Eingabefehler, Abbruch).

**Non-Goals:** siehe `proposal.md`.

## Decisions

### D1 — RE2JS statt `RegExp`

RE2JS arbeitet mit linearer Laufzeit ohne Backtracking. Die Nutzereingabe
erreicht nie `RegExp`. Preis: keine Rückverweise und keine Vor-/Rückschau; das
wird am Eingabefeld als Grund genannt. Verworfen: `RegExp` in einem eigenen
Strang (zusätzlicher nativer Anteil) und eine Prüfung auf „gefährliche Muster"
(unvollständig).

### D2 — Zeitscheiben und Obergrenze

Ausgewertet wird Feld für Feld. Nach höchstens 12 ms geht die Kontrolle an die
Ereignisschleife zurück, nach 1000 ms endet die Auswertung mit Teilergebnis und
Kennzeichnung. Eine neue Eingabe verwirft den laufenden Durchgang.

### D3 — Begrenzung der Programmgröße

Ein einzelner Feldvergleich ist nicht unterbrechbar; seine Dauer wächst mit
Programmgröße mal Textlänge. Gemessen am 2026-12-22 (Node 20, Entwicklungs-PC,
Feld mit 20 000 Zeichen): Programmgröße 28 000 etwa 3 s, 22 000 etwa 7 s. Die
Eingabe ist auf 200 Zeichen begrenzt, und Ausdrücke über 500 Programmschritten
werden nicht ausgewertet, sondern am Feld als zu aufwendig gekennzeichnet.
Übliche Suchmuster liegen unter 250. Die Grenze ist gewählt, nicht gemessen an
der Mindestplattform.

### D4 — Zuletzt gültiger Ausdruck

Bei fehlerhafter Eingabe gilt der zuletzt gültige Ausdruck weiter, auf den
aktuellen Filter angewandt. Gab es noch keinen, bleibt die Liste ohne
Texteinschränkung. Während ein neuer Ausdruck ausgewertet wird, bleiben die
bisherigen Treffer stehen und „Suche läuft" erscheint.

### D5 — Bedeutung der Filter

Leere Auswahl heißt alle. Der Zeitraum rechnet ab jetzt in ganzen 24 Stunden;
eine Meldung ohne lesbaren Zeitpunkt fällt bei gewähltem Zeitraum heraus. Die
Verteiler stammen aus dem geladenen Bestand. Angepinnte Meldungen unterliegen
Filter und Suche wie alle anderen; von zurückgezogenen ist nur der Titel
durchsuchbar.

### D6 — Kein automatisches Nachladen bei Einschränkung

Eine kurze Trefferliste steht sofort am Listenende. Automatisches Nachladen
riefe dann Seite um Seite ab. Bei aktiver Einschränkung lädt nur der Knopf.

## Risks / Trade-offs

- **[Geschwindigkeit auf dem Gerät]** Hermes ist deutlich langsamer als Node.
  Lauf und Dauer auf der Mindestplattform sind nicht geprüft.
- **[Teilergebnis bei großem Bestand]** Mit vielen geladenen Seiten kann auch
  ein harmloser Ausdruck die Obergrenze erreichen; das wird sichtbar
  gekennzeichnet.
