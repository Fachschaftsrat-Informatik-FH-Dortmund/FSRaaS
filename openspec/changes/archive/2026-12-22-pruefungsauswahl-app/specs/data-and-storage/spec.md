## MODIFIED Requirements

### Requirement: Nutzeraktion „Stundenplan leeren"

Das System muss eine Nutzeraktion bereitstellen, die alle Termine des persönlichen Stundenplans entfernt und die Einrichtung — gewählte Endpunkte und Gruppenkennung — unangetastet lässt. Die Aktion muss vor der Ausführung bestätigt werden und dabei gesondert erfragen, ob die selbst angelegten Termine mitentfernt werden sollen; diese Zusatzfrage ist mit „nein" vorbelegt. Übernommene Prüfungen werden mit entfernt, weil sie sich jederzeit aus dem Prüfungsbestand neu übernehmen lassen. Herkunft: NEU, entschieden 2026-09-08. Der Fall ist das Neuzusammenstellen des Plans innerhalb desselben Semesters. Bislang bot die Capability nur die globale Aktion „Alle lokalen Daten löschen", die auch Semesterticket, Benachrichtigungsregeln und Mensa-Einstellungen entfernt, sowie das Löschen einzelner Termine. Die Vorbelegung auf „nein" folgt daraus, dass selbst angelegte Termine Handarbeit sind und im FBWS nicht stehen: Sie lassen sich nicht wiederbeschaffen, die offiziellen jederzeit.

#### Scenario: Plan leeren, Einrichtung behalten
- **WHEN** die Nutzerin „Stundenplan leeren" auslöst und bestätigt
- **THEN** entfernt das System die offiziellen Termine des Plans und behält gewählte Endpunkte und Gruppenkennung

#### Scenario: Eigene Termine behalten
- **WHEN** die Nutzerin die Aktion bestätigt, ohne der Mitentfernung eigener Termine zuzustimmen
- **THEN** bleiben die selbst angelegten Termine im Plan erhalten

#### Scenario: Eigene Termine mitentfernen
- **WHEN** die Nutzerin der Mitentfernung eigener Termine ausdrücklich zustimmt
- **THEN** entfernt das System auch diese

#### Scenario: Prüfungen mitentfernen
- **WHEN** die Nutzerin „Stundenplan leeren" bestätigt, ohne der Mitentfernung eigener Termine zuzustimmen
- **THEN** entfernt das System auch die übernommenen Prüfungen
