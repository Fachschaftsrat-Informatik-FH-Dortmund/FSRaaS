## Context

Der persönliche Plan liegt ausschließlich auf dem Gerät. Zeiten offizieller und
eigener Termine sind Wochentag und Minuten seit Mitternacht in der Ortszeit der
Hochschule, Prüfungen sind ISO-Zeitpunkte.

## Goals / Non-Goals

Siehe `proposal.md`.

## Decisions

1. **Reine Funktion ohne Bibliothek** (`ics.ts`): Planeinträge, Zeitraum,
   Terminarten, Zeitpunkt und Texte hinein, iCalendar-Text und Terminzahl
   heraus. CRLF, Faltung bei 75 Oktetten ohne Zerteilen eines Zeichens,
   TEXT-Escaping; übrige Steuerzeichen entfallen, damit kein Feldwert eine
   eigene Zeile bilden kann.
2. **Wöchentliche Termine als Serie** (`RRULE:FREQ=WEEKLY`) in der Schnittmenge
   aus Exportzeitraum und Gültigkeitszeitraum, geprüft mit derselben Funktion
   wie in der Wochenansicht. `UNTIL` ist der Beginn des letzten Vorkommens in
   UTC.
3. **`TZID=Europe/Berlin` mit eigenem `VTIMEZONE`.** Die Wanduhrzeit bleibt über
   die Zeitumstellung gleich, unabhängig von der Zeitzone des Geräts.
   Prüfungen und einmalige Vorkommen brauchen keine Serie; Prüfungen stehen in
   UTC.
4. **`UID` aus der Kennung des Planeintrags.** Ein erneuter Import in ein
   Programm mit UID-Abgleich aktualisiert. Wird ein Eintrag aus dem Plan
   genommen und neu aufgenommen, hat er eine neue Kennung.
5. **Deaktivierung.** Dauerhaft deaktivierte Termine entfallen. Bei einer
   befristeten, noch laufenden Deaktivierung entfällt das Vorkommen am Tag des
   gespeicherten Endzeitpunkts (`EXDATE`); ein einmaliger Termin an einem
   anderen Tag bleibt enthalten.
6. **Feiertage bleiben in der Serie.** Der Feiertagshinweis der App ist ein
   Schluss, keine Angabe der Hochschule. Auch vorlesungsfreie Wochen innerhalb
   des Gültigkeitszeitraums werden nicht ausgenommen.
7. **Vorbelegung aus `semesterBeginn`/`semesterEnde`** (`GET /stammdaten`). Die
   Eingabe liegt getrennt von der Vorbelegung und hat Vorrang. Ohne Angabe
   bleibt das Feld leer.
8. **Weitergabe über das Teilen-Blatt** (`expo-sharing`). Eine Datei
   `stundenplan.ics` im Cache, vor jedem Schreiben gelöscht. Sie bleibt nach dem
   Teilen liegen, weil die empfangende App sie verzögert lesen kann.
   `expo-sharing` bringt für Android nur einen nicht exportierten
   `FileProvider` und eine `SEND`-Abfrage mit; das Config-Plugin betrifft nur
   das Empfangen und wird nicht eingetragen. `app/android/` bleibt unverändert.
9. **Fassung 57.0.22 von `expo-sharing`**, die zu den gesperrten Fassungen der
   Expo-Bausteine im Lockfile passt.
10. **Verarbeitungsverzeichnis** wird im selben Merge direkt in
    `openspec/specs/security-and-privacy/spec.md` ergänzt: Die Tabelle ist kein
    Requirement und lässt sich nicht als Delta ausdrücken.

## Risks / Trade-offs

- Programme ohne UID-Abgleich legen bei erneutem Import Doppelte an.
