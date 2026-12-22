## MODIFIED Requirements

### Requirement: Nutzeraktion „Alle lokalen Daten löschen“

Das System muss eine Nutzeraktion „Alle lokalen Daten löschen“ bereitstellen, die alle Datenklassen aus Abschnitt „Datenklassen“ vom Gerät entfernt. Herkunft: NEU (vormals DATA-F-160). Die App entfernt das Sensibelste zuerst (Semesterticket, Anmeldung), nimmt ab Beginn des Löschens keine Schreibvorgänge mehr an und startet sich danach neu, damit kein im Arbeitsspeicher gehaltener Stand zurückgeschrieben wird. Lässt sich ein Teil nicht löschen, benennt die App ihn und meldet keinen Erfolg (SEC-F-060).

#### Scenario: Aktion auslösen
- **WHEN** eine Nutzerin „Alle lokalen Daten löschen“ auslöst
- **THEN** entfernt die App alle in der Datenklassen-Übersicht gelisteten Datenklassen vom Gerät

#### Scenario: Kein Zurückschreiben
- **WHEN** während oder nach dem Löschen ein noch laufender Vorgang etwas speichern will
- **THEN** wird nichts gespeichert

#### Scenario: Neustart nach Erfolg
- **WHEN** alle Datenklassen entfernt sind
- **THEN** startet die App neu und verhält sich wie beim ersten Start

#### Scenario: Teilweise gescheitert
- **WHEN** sich ein Teil der Daten nicht entfernen lässt
- **THEN** nennt die App diesen Teil, löscht die übrigen trotzdem und bietet Wiederholen und Neustart an
