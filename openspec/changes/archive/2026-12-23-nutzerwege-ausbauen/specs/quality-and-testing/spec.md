## MODIFIED Requirements

### Requirement: Durchgespielte Nutzerwege

Das System muss die wichtigsten Wege der Nutzerin automatisiert durch die vollständige App nachweisen, über den echten Router und nur mit ersetztem Netz: den ersten Start mit allen Bereichen, die Einrichtung des Stundenplans, den Weg zum Speiseplan, das Bewerten eines Gerichts, das Finden eines freien Raums samt Besetzt-Meldung, das Lesen einer Meldung, den Sprachwechsel und das erneute Laden nach einem Serverfehler. Herkunft: NEU. Entschieden 2026-12-23: Tests einzelner Ansichten ersetzen den Router und bemerken deshalb nicht, wenn ein Weg zwischen zwei Ansichten abreißt.

#### Scenario: Weg reißt ab
- **WHEN** eine Änderung dazu führt, dass eine Ansicht auf einem dieser Wege nicht mehr erreichbar ist
- **THEN** schlägt der Test in der CI fehl

#### Scenario: Eingabe erreicht das Backend nicht
- **WHEN** eine Bewertung oder Besetzt-Meldung auf diesem Weg nicht mehr abgesendet wird
- **THEN** schlägt der Test in der CI fehl
