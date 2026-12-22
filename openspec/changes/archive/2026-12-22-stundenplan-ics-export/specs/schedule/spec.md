## MODIFIED Requirements

### Requirement: iCal-Export

Das System muss den dargestellten Stundenplan als iCal-Datei (.ics) exportierbar machen, als einmaligen, lokal erzeugten Export ohne serverseitige Beteiligung. Die Datei muss über das Teilen-Blatt des Betriebssystems weitergegeben werden, ohne dass dafür eine Geräteberechtigung angefragt wird. Wöchentliche Termine müssen als wöchentliche Serie innerhalb der Schnittmenge aus Exportzeitraum und Gültigkeitszeitraum enthalten sein, mit der Uhrzeit der Zeitzone Europe/Berlin. Eingeblendete Termine darf das System nicht exportieren. Gesetzliche Feiertage darf es nicht aus einer Serie ausnehmen, weil der Feiertagshinweis ein Schluss der App und keine Angabe der Hochschule ist. Der Bedienweg muss darauf hinweisen, dass sich die Datei nicht selbst aktualisiert, und die Zahl der enthaltenen Termine nennen. Herkunft: Recherche: WhatsApp-Chat informatik-pi-ti-ds-ws-24-25, 2026-08-25 (vormals SCHED-F-170).

#### Scenario: Export auslösen
- **WHEN** die Nutzerin den Export auslöst
- **THEN** erzeugt das System eine lokale .ics-Datei ohne Serverbeteiligung und öffnet das Teilen-Blatt

#### Scenario: Zeitumstellung innerhalb einer Serie
- **WHEN** eine wöchentliche Veranstaltung um 10:00 Uhr über die Umstellung auf Sommerzeit läuft
- **THEN** liegt sie davor und danach um 10:00 Uhr Ortszeit

#### Scenario: Letztes Vorkommen am Endtag
- **WHEN** der letzte Tag des Exportzeitraums auf den Wochentag einer Serie fällt
- **THEN** enthält die Serie das Vorkommen dieses Tages

#### Scenario: Gültigkeitszeitraum außerhalb des Exportzeitraums
- **WHEN** der Gültigkeitszeitraum eines Termins und der Exportzeitraum sich nicht überschneiden
- **THEN** ist der Termin nicht in der Datei

#### Scenario: Dauerhaft deaktivierter Termin
- **WHEN** ein Termin dauerhaft deaktiviert ist
- **THEN** ist er nicht in der Datei

#### Scenario: Für ein Vorkommen deaktivierter Termin
- **WHEN** eine wöchentliche Veranstaltung allein für das nächste Vorkommen deaktiviert ist
- **THEN** fehlt in der Serie genau dieses Vorkommen

#### Scenario: Eingeblendeter Termin
- **WHEN** eine Einblendung aktiv ist und die Nutzerin exportiert
- **THEN** enthält die Datei keinen eingeblendeten Termin

#### Scenario: Prüfung im Export
- **WHEN** eine übernommene Prüfung in den Exportzeitraum fällt
- **THEN** steht sie einmalig mit vorangestelltem „Prüfung", ihren Räumen und dem Hinweis auf die Quelle in der Datei

#### Scenario: Erneuter Export desselben Eintrags
- **WHEN** die Nutzerin denselben Planeintrag erneut exportiert
- **THEN** trägt er dieselbe UID wie zuvor

#### Scenario: Weitergabe scheitert
- **WHEN** die Datei nicht geschrieben oder das Teilen-Blatt nicht geöffnet werden kann
- **THEN** meldet das System den Fehler sichtbar und protokolliert ihn

#### Scenario: Teilen abgebrochen
- **WHEN** die Nutzerin das Teilen-Blatt ohne Auswahl schließt
- **THEN** zeigt das System keinen Fehler

### Requirement: Auswahl der Terminarten beim Export

Das System muss der Nutzerin vor jedem Export die separate Auswahl ermöglichen, ob offizielle Termine, eigene Termine und Prüfungstermine jeweils enthalten sind. Alle drei sind voreingestellt ausgewählt. Ergibt die Auswahl keinen Termin, muss das System den Export sperren und den Grund nennen. Herkunft: NEU (vormals SCHED-F-240).

#### Scenario: Export mit ausgewählten Terminarten
- **WHEN** die Nutzerin vor dem Export nur Prüfungstermine auswählt
- **THEN** enthält der Export ausschließlich Prüfungstermine

#### Scenario: Keine Terminart ausgewählt
- **WHEN** die Nutzerin alle drei Terminarten abwählt
- **THEN** sperrt das System den Export und nennt den Grund

#### Scenario: Kein Termin im Zeitraum
- **WHEN** im gewählten Zeitraum kein Termin der ausgewählten Arten liegt
- **THEN** sperrt das System den Export und nennt den Grund

### Requirement: Vorbelegter Exportzeitraum

Das System sollte den beim Kalender- und beim Datei-Export vorgeschlagenen Zeitraum auf das serverseitig gepflegte aktuelle Semester (Beginn und Ende) vorbelegen. Sind die Semesterdaten nicht verfügbar, darf das System keinen Zeitraum erfinden: Die Felder bleiben leer und sind vor dem Export auszufüllen. Eine Eingabe der Nutzerin darf durch eine später eintreffende Vorbelegung nicht überschrieben werden. Liegt das Ende vor dem Beginn, muss das System den Export sperren und den Grund nennen. Herkunft: Recherche: alte apps/android-fb4, dialog/CalendarExportDialog.java:204,215, 2026-08-26 (vormals SCHED-F-176).

#### Scenario: Export-Dialog öffnen
- **WHEN** die Nutzerin den Export-Dialog öffnet
- **THEN** sind Von- und Bis-Feld mit dem aktuellen Semester vorbelegt und bleiben änderbar

#### Scenario: Semesterdaten fehlen
- **WHEN** keine Semesterdaten verfügbar sind
- **THEN** bleiben Von und Bis leer, das System erklärt warum und sperrt den Export bis zur Eingabe

#### Scenario: Eingabe vor Eintreffen der Semesterdaten
- **WHEN** die Nutzerin ein Datum wählt, bevor die Semesterdaten eintreffen
- **THEN** bleibt ihre Eingabe bestehen

#### Scenario: Ende vor Beginn
- **WHEN** das Bis-Datum vor dem Von-Datum liegt
- **THEN** sperrt das System den Export und nennt den Grund
