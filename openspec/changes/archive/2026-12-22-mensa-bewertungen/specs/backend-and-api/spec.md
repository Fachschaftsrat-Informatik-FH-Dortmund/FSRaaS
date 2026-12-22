## ADDED Requirements

### Requirement: Eine Bewertung je Konto, Gericht und Kalendertag

Das Backend muss sicherstellen, dass je Konto, Gericht und Kalendertag höchstens eine Bewertung besteht, auch bei gleichzeitig eintreffenden Anfragen. Der Kalendertag ergibt sich aus dem Auslösezeitpunkt auf dem Gerät in der Zeitzone Europe/Berlin. Ein Zeitpunkt in der Zukunft gilt als Eingangszeitpunkt, einer von vor mehr als acht Tagen wird abgelehnt. Herkunft: NEU, Change `mensa-bewertungen`, 2026-12-22.

#### Scenario: Offline abgegebene Bewertung
- **WHEN** eine gestern ohne Verbindung abgegebene Bewertung heute eintrifft
- **THEN** zählt sie für den gestrigen Tag und sperrt eine heutige Bewertung nicht

#### Scenario: Zwei Geräte zugleich
- **WHEN** zwei Bewertungen desselben Kontos für dasselbe Gericht und denselben Tag gleichzeitig eintreffen
- **THEN** speichert das Backend genau eine und lehnt die andere mit dem Verweis auf die bestehende ab

#### Scenario: Zeitpunkt außerhalb des Fensters
- **WHEN** der Auslösezeitpunkt mehr als acht Tage zurückliegt
- **THEN** lehnt das Backend die Bewertung ab

### Requirement: Bewertungen je Speiseplan-Tag ohne Konto

Das Backend muss Durchschnitt und Anzahl der Bewertungen aller Gerichte eines Speiseplan-Tages in einer Antwort ohne Konto ausliefern, jeweils gesamt und für den aktuellen Kalendertag. Die Antwort darf keine einzelne Bewertung und keine Kennung eines Kontos enthalten. Fällt der Bewertungsbestand aus, muss der Speiseplan davon unberührt bleiben. Herkunft: NEU, Change `mensa-bewertungen`, 2026-12-22.

#### Scenario: Bewertungen eines Tages lesen
- **WHEN** eine App ohne Anmeldung die Bewertungen eines Speiseplan-Tages abruft
- **THEN** liefert das Backend je bewertetem Gericht Durchschnitt und Anzahl gesamt und für heute

#### Scenario: Heute noch keine Bewertung
- **WHEN** ein Gericht nur an früheren Tagen bewertet wurde
- **THEN** weist die Antwort für heute keine Bewertung aus statt eines Durchschnitts von null

### Requirement: Abruf der eigenen Bewertungen

Das Backend muss einem Konto die jeweils letzte eigene Bewertung je Gericht ausliefern und darf die Antwort nicht für Zwischenspeicher freigeben. Herkunft: NEU, Change `mensa-bewertungen`, 2026-12-22.

#### Scenario: Eigene Bewertungen auf einem neuen Gerät
- **WHEN** sich eine Person auf einem weiteren Gerät anmeldet und ihre Bewertungen abruft
- **THEN** liefert das Backend je bewertetem Gericht ihre letzte Bewertung und keine eines anderen Kontos

## MODIFIED Requirements

### Requirement: Serverseitige Speicherung von Mensa-Bewertungen

Das System muss Mensa-Bewertungen serverseitig speichern. Gespeichert werden Kennung, Konto-Kennung, Gerichtsschlüssel, Stufe, Zeitpunkt und Kalendertag, kein Name und kein Anzeigename. Herkunft: NEU (vormals API-F-010); gespeicherte Angaben festgelegt im Change `mensa-bewertungen`, 2026-12-22.

#### Scenario: Bewertung abgesendet
- **WHEN** eine Mensa-Bewertung beim Backend eingeht
- **THEN** speichert das Backend sie serverseitig

#### Scenario: Gespeicherte Angaben
- **WHEN** das Backend eine Bewertung speichert
- **THEN** enthält der Datensatz außer der Kennung des Kontos keine Angabe zur Person

### Requirement: Ratenbegrenzung je Konto

Das System muss die Anzahl eingehender Schreibanfragen je Konto und Zeitfenster begrenzen und eine abgewiesene Anfrage mit dem Status 429 und einer Angabe beantworten, wann ein erneuter Versuch möglich ist. Gezählt wird ausschließlich flüchtig im Arbeitsspeicher; der Schwellwert ist konfigurierbar. Herkunft: NEU (vormals API-N-010); Zählung und Antwort festgelegt im Change `mensa-bewertungen`, 2026-12-22. Die vorige Fassung begrenzte „je Person und Zeitfenster“ und ließ damit kontofreie Schreibpfade ungeschützt; das folgende Requirement schließt diese Lücke.

#### Scenario: Zu viele Bewertungen je Konto
- **WHEN** ein Konto innerhalb eines Zeitfensters mehr Schreibanfragen sendet als erlaubt
- **THEN** weist das Backend weitere Anfragen dieses Kontos für den Rest des Zeitfensters ab

#### Scenario: Anderes Konto an derselben Adresse
- **WHEN** ein Konto sein Zeitfenster ausgeschöpft hat und ein anderes Konto von derselben Netzadresse schreibt
- **THEN** nimmt das Backend die Anfrage des anderen Kontos an
