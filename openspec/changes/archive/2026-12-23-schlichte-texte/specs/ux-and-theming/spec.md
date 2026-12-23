## ADDED Requirements

### Requirement: Schlichte Nutzertexte

Das System muss Nutzertexte in kurzen, vollständigen Aussagen formulieren. Es darf Halbsätze nicht mit Gedankenstrichen aneinanderreihen und keine Begriffe aus der Technik der App verwenden, etwa „Backend" oder „Endpunkt". Herkunft: NEU. Entschieden 2026-12-23 mit der kantigen Gestaltung.

#### Scenario: Neuer Text mit Technikbegriff
- **WHEN** ein Nutzertext in einem Sprachkatalog einen dieser Begriffe oder einen Gedankenstrich enthält
- **THEN** schlägt der Test in der CI fehl
