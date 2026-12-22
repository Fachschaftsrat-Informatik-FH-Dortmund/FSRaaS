## ADDED Requirements

### Requirement: Testkonto der Store-Prüfung

Das System muss Konten, die im Identitätsanbieter der Gruppe für die Store-Prüfung angehören, in der App wie berechtigte Konten behandeln, ihnen aber keine andere Berechtigung einräumen. Das gilt auch, wenn das Konto zusätzlich eine Gruppe der Studierenden oder der Verwaltung trägt. Herkunft: NEU, Change `store-testkonto`, 2026-12-22 (ADR 0022).

#### Scenario: Anmeldung mit dem Testkonto
- **WHEN** sich eine prüfende Person mit dem Testkonto anmeldet
- **THEN** sind Stundenplan und Raumsuche in der App nutzbar

#### Scenario: Testkonto mit weiterer Gruppe
- **WHEN** das Testkonto versehentlich auch eine Verwaltungsgruppe trägt
- **THEN** verweigert das Backend ihm die Verwaltung
