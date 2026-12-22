## MODIFIED Requirements

### Requirement: Einblenden aller Veranstaltungen gewählter Module

Das System muss einen Schalter bereitstellen, der zusätzlich zu den Terminen des persönlichen Plans alle weiteren Termine der gewählten Module einblendet, abgesetzt von den eigenen dargestellt. Ein Bedienweg an einem so eingeblendeten Termin muss die Wahl zwischen „anstelle des eigenen Termins" und „zusätzlich zum eigenen Termin" anbieten. „Anstelle" darf ausschließlich Termine desselben Moduls und derselben Veranstaltungsart ersetzen; das Modul wird über `courseId`, ersatzweise über den Namen bestimmt. Herkunft: NEU, entschieden 2026-09-08. Setzt die Requirements „Einsicht in Termine anderer Gruppen" und „Übernahme des Termins einer anderen Gruppe" in der Wochenansicht um, die bislang nur im Auswahlbestand wirksam waren. Der Umfang macht die Stapelung überschneidender Termine zur Voraussetzung: Für sechs Module des 2. Fachsemesters von `INPBPI` stehen 64 Termine gegenüber 13 gewählten.

#### Scenario: Alternativen einblenden
- **WHEN** die Nutzerin den Schalter aktiviert
- **THEN** zeigt das System zusätzlich alle weiteren Termine der gewählten Module, abgesetzt von den eigenen

#### Scenario: Alternative übernehmen
- **WHEN** die Nutzerin einen eingeblendeten Termin auswählt
- **THEN** bietet das System an, ihn anstelle des eigenen Termins oder zusätzlich zu ihm in den Plan zu übernehmen

#### Scenario: Anstelle bei einem Modul ohne Kennung
- **WHEN** die Nutzerin einen eingeblendeten Termin eines Moduls ohne `courseId` anstelle des eigenen übernimmt
- **THEN** bleiben die Termine anderer Module ohne `courseId` im Plan

### Requirement: Ausdrückliches Sichern der Planung

Das System muss die im Planungsmodus getroffenen Entscheidungen erst dann in den persönlichen Plan übernehmen, wenn die Nutzerin eine dafür vorgesehene Sicherungsaktion auslöst. Bis dahin darf keine Wahl den Plan verändern. Wird ein abgewählter gespeicherter Termin vor dem Sichern wieder angewählt, muss das System den gespeicherten Eintrag beibehalten, mit Farbe, Pin, Gültigkeitszeitraum, Deaktivierung und angenommenen Konflikten; kollidiert er, gilt das Requirement „Bewusste Übernahme trotz Konflikt" wie bei einem neu gewählten Termin. Der Bildschirm muss erkennbar machen, ob ungesicherte Änderungen vorliegen. Nach dem Sichern muss das System in die Wochenansicht wechseln. Herkunft: NEU, entschieden 2026-09-08, Muster übernommen aus alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/activities/timetable/AddEventsActivity.java (Menüeintrag `speichern`), Wechsel in die Wochenansicht ergänzt 2026-09-08 aus Issue #62. Der Planungsmodus weicht damit bewusst von den übrigen gerätelokalen Speichern der App ab, die unmittelbar schreiben: Das Zusammenstellen eines Stundenplans ist eine zusammenhängende Überlegung über mehrere Wochentage hinweg, deren Zwischenstände nicht schon im Plan stehen sollen. Der Wechsel in die Wochenansicht zeigt das Ergebnis der Arbeit; ohne ihn bleibt die Nutzerin auf einem Bildschirm stehen, auf dem sich nach dem Sichern sichtbar nichts geändert hat.

#### Scenario: Wahl vor dem Sichern
- **WHEN** die Nutzerin einen Termin auswählt oder abwählt, ohne zu sichern
- **THEN** bleibt der persönliche Plan unverändert, und der Bildschirm weist die Änderung als ungesichert aus

#### Scenario: Sichern auslösen
- **WHEN** die Nutzerin die Sicherungsaktion auslöst
- **THEN** übernimmt das System sämtliche getroffenen Entscheidungen gemeinsam in den persönlichen Plan und wechselt in die Wochenansicht

#### Scenario: Nichts geändert
- **WHEN** die Nutzerin den Planungsmodus öffnet und nichts ändert
- **THEN** weist der Bildschirm keine ungesicherten Änderungen aus

#### Scenario: Abgewählten Termin wieder anwählen
- **WHEN** die Nutzerin einen gespeicherten Termin abwählt, wieder anwählt und sichert
- **THEN** bleibt der gespeicherte Eintrag erhalten, und es entsteht kein zweiter

### Requirement: Hinweis bei Semesterwechsel

Wenn sich die über INT-001 gelieferte Endpunktliste gegenüber dem zuletzt gesehenen Stand ändert, muss das System die Nutzerin darauf hinweisen und ihr die Anpassung von Endpunktauswahl und Gruppenkennung anbieten. Der Hinweis darf keine Auswahl und keinen Planeintrag von sich aus verändern. Liegt noch kein gesehener Stand vor und besteht eine Einrichtung mit Endpunkten, muss das System die erste erfolgreich von INT-001 geladene, nicht leere Endpunktliste als Stand merken. Die Rückfallliste gilt dafür nicht und wird auch nicht mit dem gemerkten Stand verglichen. Herkunft: Recherche: WhatsApp-Chat praktische-informatik-ws-23-24, 2026-08-25, auf Endpunkte umgestellt 2026-09-08; vormals SCHED-F-180. Der bisherige Anker — die Fachsemesterliste des gewählten Studiengangs — entfällt mit der Endpunktauswahl. Die Endpunktliste ist der bessere Anker: Zum Semesterbeginn wechseln die Blockwochen-Endpunkte sichtbar, und der bislang gar nicht abgedeckte Fall „ein gewählter Endpunkt existiert nicht mehr" wird mit erfasst.

#### Scenario: Semesterbeginn erkannt
- **WHEN** INT-001 Endpunkte liefert, die im zuletzt gesehenen Stand fehlten — etwa die Blockwochen des neuen Semesters
- **THEN** weist das System auf die Änderung hin und bietet die Anpassung von Endpunktauswahl und Gruppenkennung an

#### Scenario: Gewählter Endpunkt entfallen
- **WHEN** ein von der Nutzerin gewählter Endpunkt in der aktuellen INT-001-Liste fehlt
- **THEN** weist das System darauf hin, ohne die Auswahl oder bestehende Planeinträge selbsttätig zu ändern

#### Scenario: Erster Abgleich
- **WHEN** noch kein Stand gespeichert ist und die Endpunktliste erfolgreich geladen wurde
- **THEN** merkt das System sie ohne Hinweis als gesehenen Stand

#### Scenario: INT-001 nicht erreichbar
- **WHEN** nur die Rückfallliste vorliegt und sie vom gemerkten Stand abweicht
- **THEN** zeigt das System keinen Hinweis und behält den gemerkten Stand

### Requirement: Konfliktprüfung paralleler Termine

Wenn ein ausgewählter Kandidat mehrere parallele Termine (Gruppen) anbietet, muss das System jeden dieser Termine gegen die Termine des Zwischenstands auf zeitliche Konflikte prüfen und je Termin kennzeichnen, ob er konfliktfrei ist. Zwischenstand ist der gesicherte Plan samt allen in der laufenden Sitzung getroffenen, noch ungesicherten Entscheidungen. Zum gesicherten Plan zählen auch eigene Termine und Termine anderer Module, nicht aber Prüfungen und nicht Einträge, deren Gültigkeitszeitraum abgelaufen ist. Deaktivierte Termine des gesicherten Plans zählen dabei nicht als Bezugsgröße. Die Kennzeichnung kennt genau zwei Stufen — konfliktfrei oder kollidierend. Herkunft: NEU, Bezugsgröße auf den Zwischenstand umgestellt 2026-09-08, Bezug auf den Status „fest" entfallen 2026-09-08; vormals SCHED-F-290. Seit die Planung erst auf ausdrückliche Sicherung wirkt, wäre eine Prüfung allein gegen den gesicherten Plan blind für alles, was gerade entschieden wird. Die dritte Stufe für vorgemerkte Termine entfällt mit dem Status selbst; ein deaktivierter Termin bleibt außen vor, weil die Nutzerin ihn gerade nicht wahrnimmt.

#### Scenario: Mehrere parallele Gruppentermine
- **WHEN** ein Kandidat mehrere parallele Termine anbietet
- **THEN** prüft das System jeden Termin gegen die Termine des Zwischenstands und kennzeichnet ihn als konfliktfrei oder kollidierend

#### Scenario: Kollision innerhalb derselben Sitzung
- **WHEN** die Nutzerin zwei zeitlich überschneidende Termine nacheinander auswählt, ohne zwischendurch zu sichern
- **THEN** kennzeichnet das System die Kollision unmittelbar, ohne das Sichern abzuwarten

#### Scenario: Kollision mit einem deaktivierten Termin
- **WHEN** ein Kandidaten-Termin sich allein mit einem deaktivierten Termin des gesicherten Plans überschneidet
- **THEN** kennzeichnet das System ihn als konfliktfrei

#### Scenario: Kollision mit einem eigenen Termin
- **WHEN** sich ein Kandidaten-Termin mit einem eigenen Termin des gesicherten Plans überschneidet
- **THEN** kennzeichnet das System ihn als kollidierend

#### Scenario: Abgelaufener einmaliger Termin
- **WHEN** sich ein Kandidaten-Termin allein mit einem einmaligen Termin an einem vergangenen Datum überschneidet
- **THEN** kennzeichnet das System ihn als konfliktfrei

### Requirement: Konflikthinweis bei überschneidenden Terminen

Wenn sich zwei aktive Termine des persönlichen Plans zeitlich überschneiden, muss das System beide Termine mit einem sichtbaren Konflikthinweis darstellen, unabhängig davon, ob sie offiziell oder eigen sind. Zwei Termine ohne gemeinsamen Gültigkeitszeitraum überschneiden sich nicht. Hat die Nutzerin die Überschneidung nach der Anforderung zur bewussten Übernahme trotz Konflikt angenommen, darf das System keinen wiederkehrenden Konflikthinweis mehr erzeugen; das Terminpaar trägt dann allein die Kennzeichnung „Konflikt" nach dem Requirement „Bewusste Übernahme trotz Konflikt". Die Annahme gilt ausschließlich für dieses Paar: Überschneidet sich einer der beiden Termine mit einem dritten, für den keine Annahme vorliegt, muss das System dafür einen Konflikthinweis erzeugen. Ist mindestens einer der beiden Termine deaktiviert, entsteht kein Konflikthinweis. Herkunft: NEU, entschieden 2026-09-06, Bindung der Annahme an das Terminpaar entschieden 2026-09-07, Bezug vom Status „fest" auf den aktiven Zustand umgestellt 2026-09-08; Beschriftung der Kennzeichnung an das Requirement „Bewusste Übernahme trotz Konflikt" angeglichen 2026-12-22; vormals SCHED-F-230 und „Konflikthinweis bei festen Terminen". Ohne die Ausnahme für den angenommenen Konflikt entstünde eine Dauerwarnung für etwas, das die Nutzerin bewusst so will. Ohne die Bindung an das Paar entstünde die umgekehrte Fehlerart: Wird ein angenommener Gegenpart entfernt und ein anderer Termin tritt an dieselbe Stelle, bliebe die neue, nie angenommene Kollision stumm — ein stillschweigend verschluckter Befund, den die Capability `security-and-privacy` untersagt. Die Umstellung folgt dem Entfall des Status „fest"/„vorgemerkt": Wer sich zwei zeitgleiche Angebote offenhalten will, deaktiviert eines davon und bekommt damit dieselbe Ruhe, die zuvor die Vormerkung gab.

#### Scenario: Zwei aktive Termine überschneiden sich
- **WHEN** zwei aktive Termine zeitlich überschneidend sind
- **THEN** stellt das System beide mit einem sichtbaren Konflikthinweis dar

#### Scenario: Konflikt wurde bewusst angenommen
- **WHEN** die Nutzerin die Überschneidung zweier aktiver Termine bewusst angenommen hat
- **THEN** zeigt das System keinen Konflikthinweis mehr, sondern allein die Kennzeichnung „Konflikt"

#### Scenario: Angenommener Gegenpart wird durch einen anderen Termin ersetzt
- **WHEN** die Nutzerin eine Überschneidung zweier aktiver Termine angenommen hat, einen der beiden Termine entfernt und einen anderen aktiven Termin anlegt, der sich mit dem verbliebenen überschneidet
- **THEN** stellt das System für dieses neue Paar wieder einen sichtbaren Konflikthinweis dar

#### Scenario: Dritter Termin überschneidet sich zusätzlich
- **WHEN** ein aktiver Termin eine angenommene Überschneidung mit einem zweiten und zusätzlich eine nicht angenommene mit einem dritten aktiven Termin hat
- **THEN** zeigt das System für das angenommene Paar allein die Kennzeichnung „Konflikt" und für das dritte Paar einen Konflikthinweis

#### Scenario: Einer der Termine ist deaktiviert
- **WHEN** sich zwei Termine überschneiden und mindestens einer davon deaktiviert ist
- **THEN** erzeugt das System keinen Konflikthinweis

#### Scenario: Termine an verschiedenen Daten
- **WHEN** zwei einmalige Termine zur selben Uhrzeit an verschiedenen Daten liegen
- **THEN** erzeugt das System keinen Konflikthinweis
