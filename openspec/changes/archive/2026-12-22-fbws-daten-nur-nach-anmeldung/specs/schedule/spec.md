## ADDED Requirements

### Requirement: Prüfungsauswahl nur nach Anmeldung

Das System muss die Auswahl aus dem offiziellen Prüfungsplan und den Abgleich mit dessen Änderungen nur berechtigten Personen anbieten und ohne Anmeldung den Grund samt Anmeldeweg zeigen. Bereits in den eigenen Stundenplan übernommene Prüfungen müssen ohne Anmeldung sichtbar bleiben. Herkunft: NEU, Change `fbws-daten-nur-nach-anmeldung`, 2026-12-22 (ADR 0022).

#### Scenario: Prüfungsauswahl ohne Anmeldung
- **WHEN** eine Person ohne Anmeldung die Prüfungsauswahl öffnet
- **THEN** nennt das System den Grund und bietet die Anmeldung an

#### Scenario: Übernommene Prüfungen nach dem Abmelden
- **WHEN** sich eine Person mit übernommenen Prüfungen abmeldet
- **THEN** bleiben diese Prüfungen im Stundenplan sichtbar

#### Scenario: Kein Abgleich ohne Anmeldung
- **WHEN** der Stundenplan ohne Anmeldung geöffnet wird
- **THEN** fragt das System den Änderungszeitpunkt des Prüfungsplans nicht ab und zeigt deshalb keinen Fehler
