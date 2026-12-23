## ADDED Requirements

### Requirement: Hinweis bei unbekannter Adresse

Wenn die App über eine Adresse geöffnet wird, zu der es keine Ansicht gibt, muss das System das in der Sprache der App mitteilen und einen Weg zur Startansicht anbieten. Eine Übersicht der technischen Adressen darf das System nicht anzeigen. Herkunft: NEU. Entschieden 2026-12-23, nachdem beim Durchspielen die englische Standardseite des Routers erschien.

#### Scenario: Veralteter Link
- **WHEN** die Nutzerin einen Link öffnet, dessen Ziel es in der App nicht gibt
- **THEN** zeigt das System einen Hinweis und führt sie über „Zur App" zur Startansicht
