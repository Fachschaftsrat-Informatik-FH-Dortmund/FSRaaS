## ADDED Requirements

### Requirement: Hinweis auf automatisch vorbelegte Termine

Wenn das System beim Öffnen des Planungsmodus gemäß „Vorbelegung eindeutiger Veranstaltungen" selbsttätig einen oder mehrere Termine als gewählt vorbelegt, dann muss es einen schließbaren Hinweis anzeigen, der die Anzahl der automatisch gewählten Termine und den Grund nennt (nur ein Termin für diese Veranstaltungsart). Werden keine Termine automatisch vorbelegt, darf kein Hinweis erscheinen. Das Schließen des Hinweises muss die vorbelegten Termine gewählt belassen. Herkunft: Recherche: Issue #122, 2026-12-06.

#### Scenario: Automatische Vorbelegung zeigt Hinweis mit Grund
- **WHEN** der Planungsmodus geöffnet wird und mindestens eine Veranstaltungsart genau einen noch nicht gespeicherten Slot anbietet
- **THEN** belegt das System diesen Slot vor und zeigt den schließbaren Hinweis mit Anzahl und Begründung an

#### Scenario: Keine automatische Vorbelegung zeigt keinen Hinweis
- **WHEN** der Planungsmodus geöffnet wird und keine neuen Slots automatisch vorbelegt werden
- **THEN** erscheint kein Vorbelegungs-Hinweis

#### Scenario: Schließen des Hinweises belässt Auswahl
- **WHEN** die Nutzerin den Vorbelegungs-Hinweis schließt
- **THEN** verschwindet der Hinweis, und die automatisch vorbelegten Termine bleiben gewählt
