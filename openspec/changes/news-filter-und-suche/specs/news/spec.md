## MODIFIED Requirements

### Requirement: Laufzeitbegrenzung der Ausdrucksauswertung

Das System muss die Auswertung eines von der Nutzerin eingegebenen regulären Ausdrucks nach einer festen Obergrenze für Laufzeit oder Verarbeitungsaufwand abbrechen, ohne dass die Bedienoberfläche währenddessen blockiert. Herkunft: NEU (vormals NEWS-F-210). Schutz gegen katastrophales Backtracking (ReDoS). Entschieden 2026-12-22: Auswertung mit einer Engine garantiert linearer Laufzeit (RE2JS), dazu in Zeitscheiben mit einer Obergrenze von 1 Sekunde.

#### Scenario: Ausdruck mit katastrophalem Backtracking
- **WHEN** ein bewusst auf katastrophales Backtracking angelegter regulärer Ausdruck ausgewertet wird
- **THEN** bleibt die Bedienoberfläche bedienbar, und die Auswertung endet spätestens an der Obergrenze

#### Scenario: Ausdruck mit zu großem Verarbeitungsaufwand
- **WHEN** ein regulärer Ausdruck eingegeben wird, dessen Verarbeitungsaufwand die feste Obergrenze übersteigt, etwa durch geschachtelte große Wiederholungszahlen
- **THEN** wertet das System ihn nicht aus, kennzeichnet dies am Eingabefeld und lässt die zuletzt gültige Trefferliste unverändert

## ADDED Requirements

### Requirement: Hinweis auf nicht unterstützte Ausdrucksbestandteile

Falls der im erweiterten Suchmodus eingegebene reguläre Ausdruck Rückverweise oder Vor- oder Rückschau enthält, muss das System die Eingabe als Eingabefehler mit diesem Grund kennzeichnen und die zuletzt gültige Trefferliste unverändert lassen. Herkunft: NEU.

#### Scenario: Ausdruck mit Vorschau
- **WHEN** ein regulärer Ausdruck mit Vorschau, Rückschau oder Rückverweis eingegeben wird
- **THEN** nennt das System am Eingabefeld, dass dieser Bestandteil nicht unterstützt wird, und behält die zuletzt gültige Trefferliste bei
