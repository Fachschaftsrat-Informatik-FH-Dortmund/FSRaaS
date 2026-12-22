## MODIFIED Requirements

### Requirement: Direkter Zugriff bei reinen Lesepfaden

Solange eine Ansicht ausschließlich lesend auf Notenübersicht oder Wiki-Inhalte zugreift und keine Aggregation über mehrere Abfragen benötigt, muss die App diese Quelle direkt ansprechen. Stundenplandaten bezieht die App seit ADR 0022 über das eigene Backend. Herkunft: NEU (vormals ARCH-F-020); eingeschränkt im Change `fbws-datenannahme`, 2026-12-22.

#### Scenario: Wiki ohne Aggregation
- **WHEN** die App Wiki-Inhalte lädt und keine Zusammenführung mehrerer Abfragen nötig ist
- **THEN** ruft die App das Wiki direkt auf, ohne Umweg über das Backend

#### Scenario: Stundenplan ohne Aggregation
- **WHEN** die App Stundenplandaten lädt
- **THEN** ruft sie ausschließlich das eigene Backend auf, nie den Dienst der Hochschule
