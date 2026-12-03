## MODIFIED Requirements

### Requirement: Rückfallliste bei Studiengangsabruf

Falls die Studiengangsliste aus INT-001 nicht abrufbar ist, muss das System die vom Backend vorgehaltene Rückfallliste verwenden. Liegt noch eine zuvor aus INT-001 geladene Liste vor, geht diese der Rückfallliste vor; das System zeigt sie mit einem Hinweis, dass die Quelle nicht erreichbar ist, und mit ihrem Alter. Liegt keine solche Liste vor und ist die Rückfallliste leer oder ebenfalls nicht abrufbar, muss das System den Fehler- oder Offline-Zustand mit Wiederholen-Aktion zeigen und darf keinen Leerzustand zeigen. Herkunft: Recherche: alte apps/android-fb4, retrofit/TimeTableFallbackApi.java, 2026-08-25 (vormals SCHED-F-254).

#### Scenario: INT-001 nicht erreichbar
- **WHEN** INT-001 nicht erreichbar ist
- **THEN** verwendet das System die vom eigenen Backend vorgehaltene Rückfallliste

#### Scenario: Rückfallliste leer
- **WHEN** INT-001 nicht erreichbar ist, keine zuvor geladene Liste vorliegt und die Rückfallliste leer ist
- **THEN** zeigt die Einrichtung den Zustand „Quelle nicht erreichbar" mit Wiederholen-Aktion und keinen Leerzustand

#### Scenario: Rückfallliste ebenfalls nicht abrufbar
- **WHEN** INT-001 und die Rückfallliste beide nicht abrufbar sind und keine zuvor geladene Liste vorliegt
- **THEN** zeigt die Einrichtung den Zustand „Quelle nicht erreichbar" mit Wiederholen-Aktion

#### Scenario: Zuvor geladene Liste vorhanden
- **WHEN** INT-001 nicht erreichbar ist und eine zuvor aus INT-001 geladene Liste vorliegt
- **THEN** zeigt die Einrichtung diese Liste mit dem Hinweis auf die nicht erreichbare Quelle und auf das Alter der Liste

## ADDED Requirements

### Requirement: Fehlerzustand bei nicht abrufbarem Bestand des Lehrangebots

Falls der für eine Ansicht benötigte Bestand des Lehrangebots (Endpunktliste oder Termine) nicht abrufbar ist und kein zwischengespeicherter Stand vorliegt, muss das System in Modulauswahl, Planungsmodus, Gruppenkennungs-Schritt und Einblendung den Fehler- oder Offline-Zustand mit Wiederholen-Aktion zeigen, nicht einen Leerzustand, eine fortdauernde Ladeanzeige oder eine Trefferzahl über einen leeren Bestand. Der persönliche Plan und die manuelle Angabe der Gruppenkennung bleiben davon unberührt nutzbar. Herkunft: NEU, Befund 2026-11-27 (Ausfall des Stundenplan-Webservice).

#### Scenario: Modulauswahl ohne Endpunktliste
- **WHEN** Endpunkte gewählt sind, die Endpunktliste nicht abrufbar ist und kein zwischengespeicherter Stand vorliegt
- **THEN** zeigt die Modulauswahl den Zustand „Quelle nicht erreichbar" mit Wiederholen-Aktion statt „keine Treffer"

#### Scenario: Planungsmodus ohne Termine
- **WHEN** der Planungsmodus geöffnet wird und die Termine nicht abrufbar sind
- **THEN** zeigt er den Fehlerzustand mit Wiederholen-Aktion statt einer fortdauernden Ladeanzeige oder „keine Module gewählt"

#### Scenario: Gruppenkennung ohne Terminbestand
- **WHEN** Module gewählt sind und ihre Termine nicht abrufbar sind
- **THEN** zeigt der Gruppenkennungs-Schritt keine Trefferzahl, sondern den Fehlerzustand mit Wiederholen-Aktion, und die Eingabe der Kennung bleibt möglich

#### Scenario: Einblendung ohne Auswahlbestand
- **WHEN** die Einblendung aktiv ist und der Auswahlbestand nicht abrufbar ist
- **THEN** meldet das System ihn als nicht verfügbar und bietet Wiederholen an, und der eigene Plan bleibt vollständig sichtbar
