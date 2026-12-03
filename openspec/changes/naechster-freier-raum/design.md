## Context

Die Sicht „Freie Räume" (Change `raumsuche-app`) leitet ihr Ergebnis in der
App ab: `/raeume/uebersicht?zeitpunkt=<von>` geschnitten mit der kuratierten
Liste aus `/stammdaten`, berechnet in `freieRaeume.ts`.

Die Laufwege liegen als `LaufwegEintrag` (`vonRoomId`, `nachRoomId`, `gewicht`
in Minuten) in der Datenbank. Lesbar sind sie nur über
`GET /verwaltung/laufwege` mit Rolle. Das Backend lehnt beim Speichern
Selbstbezug und leere Kennungen ab, prüft aber weder das Vorzeichen des
Gewichts noch Doppeleinträge, und vergleicht Kennungen ohne Rücksicht auf
Groß-/Kleinschreibung. Unbekannte Kennungen (Treppenhaus, Gang) sind
ausdrücklich zulässig.

## Goals / Non-Goals

**Goals:** Referenzraum eingeben und die freien Räume nach Fußweg sehen, mit
nachvollziehbarem Rückfall, wo die Daten fehlen.

**Non-Goals:** siehe `proposal.md`. Zusätzlich keine Speicherung des
Referenzraums auf dem Gerät.

## Decisions

**Nähe-Berechnung in der App.** Die Freie-Raum-Logik (Zeitraum, Schließzeit,
Filter) liegt bereits dort; die Nähe-Suche ordnet nur deren Ergebnis.
Alternative: ein Endpunkt „nächster freier Raum" im Backend. Verworfen, weil er
die Freie-Raum-Logik in C# doppeln müsste. Folge wie gehabt: Das Backend
liefert nur Bestand.

**Eigener Endpunkt `/raeume/laufwege`, nicht Teil von `/stammdaten`.** Die
Laufwege sind eine eigene Sammlung mit eigener Stand-Kennung und eigener
Pflegeseite. In `Stammdaten` aufgenommen, müsste das Ersetzen der Stammdaten
sie mittragen. Die Antwort ist die nackte Liste wie beim Verwaltungs-GET, mit
demselben Schema `Laufweg`, ohne `ETag` (die App ersetzt nichts). Abgefragt
wird erst, wenn ein Referenzraum gesetzt ist.

**Zwischenspeicher wie Stammdaten.** Gleiche Pflege, gleicher Takt: nach einem
Tag wird neu abgerufen, scheitert das, gilt der alte Stand weiter.
Ein mitgelieferter Ausgangsbestand ist unnötig: Offline ist die Raumsuche
ohnehin nicht verfügbar.

**Ungerichteter Graph, Dijkstra.** „Nachbarschaftsgraph" (2026-08-26) heißt:
Wer A–B erfasst, muss B–A nicht erfassen. Bei doppelten Einträgen zählt das
kleinere Gewicht. Gewicht 0 ist zulässig, negative Gewichte werden übergangen
und protokolliert, weil sie keinen Fußweg beschreiben und Dijkstra sie nicht
verträgt. Der Graph hat einige Dutzend Knoten; eine lineare Suche nach dem
nächsten Knoten genügt statt einer Prioritätswarteschlange. Summen werden auf
Tausendstel gerundet, damit Gleitkommareste die Reihenfolge nicht verdrehen.

**Kandidaten sind das Ergebnis der Freie-Raum-Suche.** „Tatsächlich frei"
heißt: laut Raumplan über den ganzen gewählten Zeitraum frei, kuratiert, vor
der Schließzeit — dieselbe Bedingung wie in der allgemeinen Suche. Zwei
verschiedene Begriffe von „frei" in derselben Sicht wären nicht erklärbar.
Besetzt-Meldungen filtern nicht (siehe Spec-Delta).

**Geordnete Liste statt eines einzelnen Treffers.** Das Requirement verlangt
den nächstgelegenen Raum; er steht oben und ist gekennzeichnet. Die weiteren
bleiben darunter, weil der erste trotz Raumplan besetzt sein kann. Alle Räume
mit dem kleinsten Fußweg tragen „Nächstgelegen": Auf einem Gang sind
Gleichstände normal.

**Minuten gerundet, mindestens 1.** Die Anzeige lautet „ca. N Min. Fußweg";
Bruchteile täuschten eine Genauigkeit vor, die handgepflegte Werte nicht
haben. Der Referenzraum selbst zeigt „Dein Referenzraum".

**Referenzraum als Eingabefeld in der Sicht „Freie Räume".** Eine Zeile über
der Liste: Kennung und „In der Nähe suchen", bei gesetztem Raum „Entfernen".
Übernommen wird erst beim Absenden, damit halbe Kennungen keine
„keine Daten"-Meldung auslösen. Die Eingabe wird wie in der Übersicht
getrimmt und großgeschrieben. Alternative: eine Auswahlliste aus den
Laufwege-Knoten. Verworfen, weil die Liste auch Treppenhäuser und Gänge
enthält und die Kennung am Türschild steht. Der Wert lebt nur in der Sicht:
Der Standort wechselt, ein gemerkter Raum wäre meist falsch.

**„Keine Laufwege-Daten" heißt: kommt in keinem gültigen Eintrag vor.** Ein
Tippfehler führt zur selben Meldung; sie nennt deshalb die eingegebene Kennung
und bittet, die Schreibweise zu prüfen. Eine zusätzliche Prüfung „Raum
unbekannt" ist nicht nötig, weil ein bekannter Raum ohne Laufwege dieselbe
Folge hat.

## Risks / Trade-offs

- **Laufwege sind noch nicht erfasst** (der frühere Lageplan ist verloren,
  sie entstehen von Hand). Bis dahin meldet jede Nähe-Suche „keine Daten".
  Das ist das spezifizierte Verhalten.
- **Lückenhafter Graph** lässt freie Räume aus der Nähe-Suche fallen.
  Gemildert durch die genannte Anzahl und den Weg zur allgemeinen Suche.
- **Frisch gepflegte Laufwege** erscheinen bei vorgehaltenem Stand erst nach
  bis zu einem Tag.
- **Mehr Bedienelemente über der Liste.** Auf kleinen Geräten wird die Liste
  kürzer; zu prüfen bei der Geräteabnahme.
- **Kein Live-Nachweis.** INT-009 ist derzeit nicht erreichbar.
