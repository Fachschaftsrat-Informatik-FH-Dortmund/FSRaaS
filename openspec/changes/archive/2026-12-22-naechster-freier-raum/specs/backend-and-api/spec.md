## ADDED Requirements

### Requirement: Kontofreie Auslieferung der Laufwege

Das System muss der App die gepflegten Laufwege ohne Anmeldung ausliefern. Herkunft: NEU, Change `naechster-freier-raum`, 2026-12-03. Die Nähe-Suche der Raumsuche ist kontofrei; die Pflege der Laufwege bleibt der Rolle FSR-Redaktion vorbehalten. Die Laufwege enthalten ausschließlich Raumkennungen und Fußweg-Minuten, keinen Personenbezug.

#### Scenario: Abruf ohne Anmeldung
- **WHEN** die App die Laufwege ohne Anmeldung abruft
- **THEN** liefert das Backend alle gepflegten Einträge mit beiden Raumkennungen und dem Gewicht

#### Scenario: Keine Laufwege gepflegt
- **WHEN** noch kein Laufweg gepflegt ist
- **THEN** antwortet das Backend mit einer leeren Liste, nicht mit einem Fehler
