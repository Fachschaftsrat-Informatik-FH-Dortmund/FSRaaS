## MODIFIED Requirements

### Requirement: Wiederkehrend oder einmalig bei eigenen Terminen

Das System muss beim Anlegen eines eigenen Eintrags die Wahl ermöglichen, ob er wöchentlich wiederkehrt oder einmalig an einem bestimmten Datum stattfindet. Wird der Eintrag aus dem Planungsmodus heraus angelegt, ist er stets wöchentlich wiederkehrend und liegt auf dem dort gerade sichtbaren Wochentag; das System bietet in diesem Fall weder die Wahl der Wiederholung noch die des Wochentags an. Der Wochentag eines einmaligen eigenen Eintrags muss aus seinem Datum in der lokalen Zeitzone folgen; das System bietet für ihn keine Wahl des Wochentags an. Das gilt auch, wenn ein eigener Termin nachträglich über seinen Gültigkeitszeitraum auf genau einen Tag eingeschränkt wird, und für bereits gespeicherte widersprüchliche Einträge: Das Datum gewinnt, kein Eintrag wird verworfen. Offizielle Termine behalten ihren Wochentag. Herkunft: Recherche: Rücksprache Studierender, 2026-09-04, Festlegung für den Planungsmodus ergänzt 2026-09-08 aus Issue #62; vormals SCHED-F-730. Der Planungsmodus stellt einen Wochenstundenplan zusammen; ein einmaliges Ereignis gehört dort nicht hin, und der Wochentag steht durch den sichtbaren Tag bereits fest. Die bisherige Umsetzung gab den Wochentag als Vorgabe mit, ließ das Auswahlfeld aber bedienbar — eine Änderung dort hätte den Termin aus dem gerade bearbeiteten Tag herausfallen lassen. Entschieden 2026-12-22.

#### Scenario: Wöchentlich wiederkehrender Eintrag
- **WHEN** die Nutzerin einen eigenen Eintrag als wöchentlich wiederkehrend anlegt
- **THEN** erscheint er in jeder Woche seines Gültigkeitszeitraums

#### Scenario: Einmaliger Eintrag
- **WHEN** die Nutzerin einen eigenen Eintrag als einmalig an einem Datum anlegt
- **THEN** erscheint er nur in der Woche dieses Datums

#### Scenario: Eintrag aus dem Planungsmodus
- **WHEN** die Nutzerin einen eigenen Termin aus dem Planungsmodus heraus anlegt
- **THEN** bietet das System weder die Wahl der Wiederholung noch die des Wochentags an, und der Eintrag ist wöchentlich wiederkehrend auf dem dort sichtbaren Wochentag

#### Scenario: Wochentag eines einmaligen Eintrags
- **WHEN** die Nutzerin im Editor Montag gewählt hat, den Eintrag dann auf einmalig stellt und ein Datum wählt, das auf einen Mittwoch fällt
- **THEN** blendet das System das Wochentagsfeld aus, speichert Mittwoch als Wochentag und zeigt den Eintrag am Mittwoch der Woche dieses Datums
