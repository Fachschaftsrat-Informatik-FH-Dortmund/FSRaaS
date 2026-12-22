## MODIFIED Requirements

### Requirement: Auswahl aus dem offiziellen Prüfungsplan

Das System muss der Nutzerin die Auswahl relevanter Prüfungen aus dem vom Backend bereitgestellten Prüfungsbestand ermöglichen, einschließlich Prüfungen, die die Nutzerin nachholen möchte. Der Bestand wird aus dem Raumplan abgeleitet (INT-009 über INT-008, siehe Capability `backend-and-api`); ein manueller Import entfällt. Der Bedienweg zur Auswahl muss bei vorhandenem Bestand immer sichtbar ausweisen, dass der Bestand unvollständig ist, mit der gelieferten Abdeckung in Prozent und deren Messdatum. Eine übernommene Prüfung steht einmalig an ihrem Datum im Plan, ist nicht bearbeitbar, aber entfernbar und deaktivierbar. Herkunft: NEU, entschieden 2026-09-06; vormals SCHED-F-200. Prüfungen zu Veranstaltungen des eigenen Plans sind über die Modulnummer zugeordnet; Nachholprüfungen aus Veranstaltungen außerhalb des Plans sind nur über Bezeichnung oder Modulnummer auffindbar, weil der Raumplan — anders als die entfallene Intranet-Excel — keine Zuordnung zu Studiengang, Vertiefung, Prüfungsordnung und Fachsemester führt.

#### Scenario: Prüfung auswählen
- **WHEN** die Nutzerin aus dem bereitgestellten Prüfungsbestand eine für sie relevante Prüfung wählt
- **THEN** übernimmt das System diese Prüfung in den persönlichen Stundenplan

#### Scenario: Prüfung zur eigenen Veranstaltung
- **WHEN** die Nutzerin zu einer Veranstaltung ihres Plans die zugehörige Prüfung aufruft
- **THEN** zeigt das System sie anhand der Modulnummer zugeordnet an

#### Scenario: Nachholprüfung suchen
- **WHEN** die Nutzerin eine Prüfung zu einer Veranstaltung sucht, die nicht in ihrem Plan steht
- **THEN** findet das System sie über Bezeichnung oder Modulnummer und übernimmt sie auf Auswahl in den persönlichen Stundenplan

#### Scenario: Unvollständigkeit ausgewiesen
- **WHEN** der Prüfungsbestand angezeigt wird, auch ohne einen einzigen Treffer
- **THEN** nennt das System die Abdeckung in Prozent und das Messdatum

#### Scenario: Noch kein Prüfungsbestand
- **WHEN** das Backend den Abruf mit 503 `pruefungsbestand_nicht_verfuegbar` beantwortet
- **THEN** erklärt das System in eigenen Worten, dass noch kein Bestand vorliegt, und zeigt keine leere Liste

#### Scenario: Veralteter Bestand
- **WHEN** der Bestand beim Abruf älter war als der sechsstündige Abruftakt des Backends
- **THEN** weist das System sein Alter aus

#### Scenario: Übernommene Prüfung entfernen
- **WHEN** die Nutzerin eine übernommene Prüfung entfernt
- **THEN** nimmt das System sie aus dem Plan, ohne andere Einträge zu ändern

#### Scenario: Raum nicht angegeben
- **WHEN** eine Prüfung ohne Raum im Bestand steht
- **THEN** zeigt das System „Raum nicht angegeben"

### Requirement: Visuelle Kennzeichnung von Prüfungsterminen

Wenn ein Termin eine aus dem offiziellen Prüfungsplan übernommene Prüfung ist, muss das System ihn visuell gesondert von regulären Terminen kennzeichnen. Die Kennzeichnung trägt Symbol und den Text „Prüfung", auch im Vorlesetext, und einen abgesetzten Rahmen; Farbe allein genügt nicht. Herkunft: NEU (vormals SCHED-F-210); auf den offiziellen Prüfungsbestand eingegrenzt 2026-09-11 nach dem Gerätetest vom 2026-09-09 (Issue #68). Die zweite bisherige Quelle — ein eigener, als Prüfung gekennzeichneter Termin — entfällt mit dem Requirement „Eigenen Termin als Prüfung kennzeichnen".

#### Scenario: Prüfungstermin im Plan
- **WHEN** ein aus dem Prüfungsplan übernommener Termin im Plan steht
- **THEN** stellt das System ihn visuell gesondert von regulären Terminen dar

#### Scenario: Termindetail einer Prüfung
- **WHEN** die Nutzerin eine übernommene Prüfung öffnet
- **THEN** zeigt das System Datum, Zeitraum, Räume, Modulnummer und den Hinweis auf den Raumplan als Quelle

### Requirement: Benachrichtigung bei Prüfungsplan-Aktualisierung

Wenn das Backend eine Aktualisierung des Prüfungsbestands meldet und mindestens einer der lokal ausgewählten Prüfungstermine der Nutzerin davon betroffen ist, muss das System die Nutzerin darüber informieren. Der Abgleich erfolgt beim Anzeigen der Wochenansicht und nur, solange eine künftige Prüfung im Plan steht; eine Push-Benachrichtigung gibt es nicht. Der Hinweis nennt die bisherigen und, soweit vorhanden, die neuen Angaben. Das System darf den Plan dabei nie selbsttätig ändern oder kürzen. Herkunft: NEU, entschieden 2026-09-06; vormals SCHED-F-220. Verträgt sich mit der Anforderung „Kein serverseitiges Speichern des persönlichen Stundenplans" der Capability `backend-and-api` (API-F-100): Das Backend meldet nur, dass sich der Bestand geändert hat; der Abgleich erfolgt lokal gegen die ausschließlich gerätegespeicherte Auswahl, indem die App den geänderten Bestand abruft und gegen ihre Auswahl hält.

#### Scenario: Ausgewählte Prüfung betroffen
- **WHEN** eine Aktualisierung des Prüfungsbestands einen lokal ausgewählten Prüfungstermin betrifft
- **THEN** informiert das System die Nutzerin darüber

#### Scenario: Keine ausgewählte Prüfung betroffen
- **WHEN** sich der Prüfungsbestand ändert, ohne einen lokal ausgewählten Termin zu betreffen
- **THEN** informiert das System die Nutzerin nicht

#### Scenario: Geänderte Prüfung übernehmen
- **WHEN** sich Zeit oder Räume einer ausgewählten Prüfung eindeutig geändert haben und die Nutzerin „Übernehmen" wählt
- **THEN** ersetzt das System die Angaben dieser Prüfung durch die neuen

#### Scenario: Entfallene Prüfung
- **WHEN** eine ausgewählte künftige Prüfung im Bestand nicht mehr auffindbar ist
- **THEN** meldet das System das und belässt die Prüfung im Plan

#### Scenario: Mehrere Kandidaten
- **WHEN** mehrere Prüfungen gleicher Modulnummer und Bezeichnung in Frage kommen und keine zeitgleich ist
- **THEN** nennt das System die Kandidaten und bietet keine Übernahme an

#### Scenario: Kein selbsttätiges Ändern
- **WHEN** ein Hinweis angezeigt wird und die Nutzerin nichts wählt
- **THEN** bleibt der Plan unverändert

#### Scenario: Hinweis erledigt
- **WHEN** die Nutzerin „Verstanden" wählt
- **THEN** erscheint der Hinweis erst wieder, wenn sich der Bestand erneut ändert oder die Nutzerin eine weitere Prüfung übernimmt

#### Scenario: Unerledigter Hinweis nach Neustart
- **WHEN** ein Hinweis angezeigt wurde und die Nutzerin die App neu startet, ohne ihn zu erledigen
- **THEN** zeigt das System ihn erneut an

#### Scenario: Prüfung aus älterem Bestand übernommen
- **WHEN** die Nutzerin eine Prüfung aus einem zwischengespeicherten Bestand übernimmt, der inzwischen überholt ist
- **THEN** hält das System sie gegen den aktuellen Bestand und informiert über die Abweichung

#### Scenario: Abgleich nicht möglich
- **WHEN** der Abruf für den Abgleich fehlschlägt
- **THEN** gilt der Änderungsstand nicht als abgeglichen

### Requirement: Kennzeichnung vorlesungsfreier Wochen

Falls die angezeigte Woche außerhalb der Vorlesungszeit liegt, muss das System dies kenntlich machen, statt einen regulären Plan darzustellen. Übernommene Prüfungen gehören nicht zum regulären Plan und bleiben auch in solchen Wochen sichtbar. Herkunft: Recherche: Rücksprache Studierender, 2026-09-04 (vormals SCHED-F-510).

#### Scenario: Vorlesungsfreie Woche angezeigt
- **WHEN** die angezeigte Woche außerhalb der Vorlesungszeit liegt
- **THEN** kennzeichnet das System sie als vorlesungsfrei statt eines regulären Plans

#### Scenario: Prüfung in vorlesungsfreier Woche
- **WHEN** eine übernommene Prüfung in einer vorlesungsfreien Woche liegt
- **THEN** zeigt das System die Kennzeichnung der Woche und die Prüfung

## ADDED Requirements

### Requirement: Prüfungen außerhalb der wöchentlichen Planung

Das System darf eine übernommene Prüfung im Planungsmodus und im automatischen Planungsvorschlag nicht als wöchentlich belegte Zeit werten. Herkunft: NEU, entschieden 2026-12-22. Eine Prüfung findet einmal statt, der Planungsmodus stellt ein Wochenraster zusammen.

#### Scenario: Vorschlag bei Prüfung zur selben Uhrzeit
- **WHEN** eine Prüfung auf denselben Wochentag und dieselbe Uhrzeit fällt wie ein Gruppen-Slot
- **THEN** behandelt der Planungsvorschlag den Slot als frei
