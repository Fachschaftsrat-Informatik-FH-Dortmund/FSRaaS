## ADDED Requirements

### Requirement: Benachrichtigung bei ausbleibenden Lieferungen

Falls der Health-Check die Annahme als fehlgeschlagen meldet oder nicht antwortet, muss das System den FSR benachrichtigen, ohne dass jemand nachsieht: Eine zeitgesteuerte Prüfung legt dafür ein Issue im Projekt-Repo an, solange noch keines offen ist, und schließt es, sobald die Lieferungen wieder ankommen. Herkunft: NEU, Change `abrufdienst`, 2026-12-22 (ADR 0022).

#### Scenario: Lieferungen bleiben aus
- **WHEN** der Health-Check die Annahme als fehlgeschlagen meldet und kein Issue dazu offen ist
- **THEN** entsteht ein Issue

#### Scenario: Ausfall dauert an
- **WHEN** bereits ein Issue dazu offen ist
- **THEN** entsteht kein weiteres

#### Scenario: Wieder in Ordnung
- **WHEN** der Health-Check die Annahme wieder als erfolgreich meldet
- **THEN** wird das offene Issue geschlossen
