## MODIFIED Requirements

### Requirement: Kein kommentarloses Löschen bei inkonsistentem Bestand

Falls beim Laden des lokal gespeicherten Stundenplans eine unerwartete oder inkonsistente Datenmenge festgestellt wird, muss das System den Fehler protokollieren und die Nutzerin informieren, statt den Bestand kommentarlos zu löschen. Nicht lesbare Rohdaten — einzelne Einträge oder der ganze Bestand — muss das System vor dem ersten Schreibvorgang gesondert auf dem Gerät sichern; eine vorhandene Sicherung wird ergänzt, nie überschrieben, und hält keine Doppelten. Gelingt die Sicherung nicht, darf das System den Bestand nicht überschreiben. Der Hinweis erscheint in der Wochenansicht, nennt die Zahl der nicht lesbaren Einträge — bei nicht lesbarem Gesamtbestand diesen Umstand —, ist abweisbar und erscheint für dieselben Einträge nicht erneut. Er stellt keine Wiederherstellung in Aussicht. Herkunft: Alt: bewusst verworfen (vormals DATA-F-020). Die Flutter-Alt-App löscht bei einer unerwarteten Eintragsanzahl den gesamten Bestand kommentarlos und legt ihn neu an — Datenverlust ohne Rückfrage, ausdrücklich nicht übernommen.

#### Scenario: Inkonsistenter Stundenplan-Bestand
- **WHEN** beim Laden des lokal gespeicherten Stundenplans eine inkonsistente Datenmenge festgestellt wird
- **THEN** protokolliert das System den Fehler und informiert die Nutzerin, statt den Bestand zu löschen

#### Scenario: Schreiben nach verworfenem Eintrag
- **WHEN** ein Eintrag nicht lesbar ist und die Nutzerin danach den Stundenplan ändert
- **THEN** liegen die nicht lesbaren Rohdaten weiterhin gesichert auf dem Gerät

#### Scenario: Gesamtbestand nicht lesbar
- **WHEN** der gespeicherte Bestand keine Liste von Einträgen ist oder sich nicht lesen lässt
- **THEN** sichert das System ihn vor dem ersten Schreibvorgang und weist darauf hin

#### Scenario: Hinweis abgewiesen
- **WHEN** die Nutzerin den Hinweis mit „Verstanden" abweist
- **THEN** erscheint er für dieselben Einträge nicht wieder

### Requirement: Nutzeraktion „Stundenplan leeren"

Das System muss eine Nutzeraktion bereitstellen, die alle Termine des persönlichen Stundenplans entfernt und die Einrichtung — gewählte Endpunkte und Gruppenkennung — unangetastet lässt. Die Aktion muss vor der Ausführung bestätigt werden und dabei gesondert erfragen, ob die selbst angelegten Termine mitentfernt werden sollen; diese Zusatzfrage ist mit „nein" vorbelegt. Übernommene Prüfungen werden mit entfernt, weil sie sich jederzeit aus dem Prüfungsbestand neu übernehmen lassen. Die Sicherung nicht lesbarer Einträge (Requirement „Kein kommentarloses Löschen bei inkonsistentem Bestand") wird nur entfernt, wenn die Nutzerin auch die eigenen Termine mitentfernt, weil sie eigene Termine enthalten kann; das gilt ebenso für „Stundenplan zurücksetzen". Herkunft: NEU, entschieden 2026-09-08. Der Fall ist das Neuzusammenstellen des Plans innerhalb desselben Semesters. Bislang bot die Capability nur die globale Aktion „Alle lokalen Daten löschen", die auch Semesterticket, Benachrichtigungsregeln und Mensa-Einstellungen entfernt, sowie das Löschen einzelner Termine. Die Vorbelegung auf „nein" folgt daraus, dass selbst angelegte Termine Handarbeit sind und im FBWS nicht stehen: Sie lassen sich nicht wiederbeschaffen, die offiziellen jederzeit.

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

#### Scenario: Sicherung bei behaltenen eigenen Terminen
- **WHEN** die Nutzerin den Plan leert, ohne der Mitentfernung eigener Termine zuzustimmen
- **THEN** bleibt die Sicherung nicht lesbarer Einträge erhalten

#### Scenario: Sicherung bei mitentfernten eigenen Terminen
- **WHEN** die Nutzerin der Mitentfernung eigener Termine zustimmt
- **THEN** entfernt das System auch die Sicherung
