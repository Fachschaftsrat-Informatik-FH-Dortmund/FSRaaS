## ADDED Requirements

### Requirement: Berechtigung „FB4-Angehörige" aus dem Identitätsanbieter

Das System muss die Berechtigung „FB4-Angehörige" aus der Gruppenzugehörigkeit im Identitätsanbieter ableiten. Eine Anmeldung ohne diese Gruppe darf nicht genügen, weil eigene Authentik-Konten keine Zugehörigkeit zum Fachbereich belegen. Die Rollen FSR-Redaktion und Moderation müssen die Berechtigung einschließen. Herkunft: NEU, Change `fbws-daten-nur-nach-anmeldung`, 2026-12-22 (ADR 0022).

#### Scenario: Konto mit Gruppe
- **WHEN** ein Zugriffstoken die Gruppe der FB4-Studierenden trägt
- **THEN** gilt die Person als berechtigt

#### Scenario: Eigenes Konto ohne Gruppe
- **WHEN** sich eine Person mit einem eigenen Authentik-Konto ohne diese Gruppe anmeldet
- **THEN** gilt sie als angemeldet, aber nicht als berechtigt

#### Scenario: Verwaltungsrolle
- **WHEN** ein Zugriffstoken nur eine Verwaltungsrolle trägt
- **THEN** gilt die Person ebenfalls als berechtigt
