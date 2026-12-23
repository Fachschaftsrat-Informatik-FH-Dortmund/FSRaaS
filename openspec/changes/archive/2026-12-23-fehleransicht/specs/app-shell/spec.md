## ADDED Requirements

### Requirement: Auffangansicht bei einem Fehler in einer Ansicht

Wenn der Aufbau einer Ansicht scheitert, muss das System an ihrer Stelle einen Hinweis mit der Möglichkeit zum erneuten Versuch anzeigen und den Fehler protokollieren. Kopfzeile, Tab-Leiste und die übrigen Bereiche müssen bedienbar bleiben. Scheitert die App außerhalb einer Ansicht, muss der Hinweis den ganzen Bildschirm einnehmen. Herkunft: NEU. Entschieden 2026-12-23, nachdem beim Durchspielen eine Ansicht mit unerwarteten Daten die ganze App leer ließ.

#### Scenario: Ansicht scheitert
- **WHEN** eine Ansicht beim Aufbau einen Fehler auslöst
- **THEN** zeigt das System dort einen Hinweis, und die Nutzerin kann in einen anderen Bereich wechseln

#### Scenario: Erneuter Versuch
- **WHEN** die Nutzerin „Erneut versuchen" wählt und die Ursache behoben ist
- **THEN** zeigt das System die Ansicht
