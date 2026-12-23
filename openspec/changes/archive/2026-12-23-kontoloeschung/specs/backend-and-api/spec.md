## ADDED Requirements

### Requirement: Trennen der Bewertungen vom Konto

Das System muss auf Anforderung des angemeldeten Kontos den Kontobezug aller Bewertungen dieses Kontos dauerhaft entfernen. Stufe, Gericht und Zeitpunkt bleiben, damit Gesamt- und Tagesbewertung unverändert sind. Herkunft: NEU, Change `kontoloeschung`, 2026-12-23.

#### Scenario: Konto mit Bewertungen
- **WHEN** ein Konto mit mehreren Bewertungen die Trennung anfordert
- **THEN** trägt keine davon mehr einen Kontobezug, und Durchschnitt und Anzahl der Gerichte bleiben gleich

#### Scenario: Bewertungen anderer Konten
- **WHEN** ein Konto die Trennung anfordert
- **THEN** bleiben die Bewertungen anderer Konten ihrem Konto zugeordnet

#### Scenario: Wiederholter Aufruf
- **WHEN** ein Konto ohne zugeordnete Bewertungen die Trennung anfordert
- **THEN** antwortet das Backend ebenso mit Erfolg

#### Scenario: Ohne Anmeldung
- **WHEN** der Aufruf kein gültiges Zugriffstoken trägt
- **THEN** lehnt das Backend ihn ab, ohne etwas zu verändern
