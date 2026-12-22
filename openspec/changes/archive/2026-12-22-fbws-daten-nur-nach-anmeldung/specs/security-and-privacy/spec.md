## ADDED Requirements

### Requirement: Kein Festhalten von Abrufen der Stundenplan- und Raumdaten

Das System darf nicht festhalten, welche Person welche Stundenplan- oder Raumdaten abruft. Weder Protokolle noch gespeicherte Besetzt-Meldungen dürfen eine Kennung des Kontos oder des Zugriffstokens enthalten. Herkunft: NEU, Change `fbws-daten-nur-nach-anmeldung`, 2026-12-22 (ADR 0022).

#### Scenario: Abruf der Raumbelegung
- **WHEN** eine berechtigte Person die Belegung eines Raums abruft
- **THEN** entsteht kein Protokolleintrag mit Konto, Token oder Netzadresse

#### Scenario: Besetzt-Meldung einer angemeldeten Person
- **WHEN** eine angemeldete Person einen Raum als besetzt meldet
- **THEN** enthält der gespeicherte Datensatz keine Kennung ihres Kontos
