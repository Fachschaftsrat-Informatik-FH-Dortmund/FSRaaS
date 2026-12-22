## ADDED Requirements

### Requirement: Einrichtung des Stundenplans nur nach Anmeldung

Das System muss Endpunktauswahl, Modulauswahl und Planungsmodus nur berechtigten Personen zeigen und sonst den Grund samt Anmeldeweg nennen. Der persönliche Stundenplan, eigene Termine, der Export und die Eingabe der Gruppenkennung müssen ohne Anmeldung nutzbar bleiben, ebenso bereits geladene Termine. Herkunft: NEU, Change `fbws-datenannahme`, 2026-12-22 (ADR 0022).

#### Scenario: Einrichtung ohne Anmeldung
- **WHEN** eine Person ohne Anmeldung die Einrichtung öffnet
- **THEN** nennt das System den Grund und bietet die Anmeldung an, ohne Daten abzurufen

#### Scenario: Stundenplan nach dem Abmelden
- **WHEN** sich eine Person mit eingerichtetem Stundenplan abmeldet
- **THEN** bleiben Termine, eigene Termine und Export vollständig nutzbar

#### Scenario: Ohne eingerichteten Plan
- **WHEN** eine Person ohne Anmeldung und ohne Plan den Stundenplan öffnet
- **THEN** kann sie eigene Termine anlegen und erreicht die Einrichtung mit dem Anmeldeweg

### Requirement: Letzter Stand des Lehrangebots bei Ausfall

Falls das Backend Endpunkte oder Termine nicht auffrischen kann, muss das System den zuletzt geladenen Stand weiterverwenden und in der Einrichtung dessen Zeitpunkt nennen. Dasselbe gilt, wenn das Backend selbst nur einen älteren Stand ausliefert. Herkunft: NEU, Change `fbws-datenannahme`, 2026-12-22 (ADR 0022). Ersetzt das Requirement „Rückfallliste bei Studiengangsabruf" (vormals SCHED-F-254).

#### Scenario: Backend nicht erreichbar
- **WHEN** das Backend nicht erreichbar ist und eine früher geladene Endpunktliste vorliegt
- **THEN** zeigt die Einrichtung diese Liste mit Hinweis und Zeitpunkt

#### Scenario: Backend liefert einen älteren Stand
- **WHEN** das Backend meldet, dass die Quelle zuletzt nicht erreichbar war
- **THEN** zeigt die Einrichtung die Liste mit dem Zeitpunkt dieses Stands

#### Scenario: Kein Stand vorhanden
- **WHEN** weder das Backend noch das Gerät einen Stand hat
- **THEN** zeigt die Einrichtung den Zustand „Quelle nicht erreichbar" mit Wiederholen-Aktion und keinen Leerzustand

### Requirement: Eingabe der Gruppenkennung von Hand

Das System muss die Gruppenkennung über ein einzelnes Textfeld festlegbar machen, das Buchstabe und Zahl verlangt. Eine Matrikelnummer darf es dafür nicht erfragen. Herkunft: Recherche: Rücksprache Studierender, 2026-09-04, Zahlenpflicht ergänzt 2026-09-06, Eingabeform auf ein Textfeld umgestellt 2026-09-08; alleiniger Weg seit Change `fbws-datenannahme`, 2026-12-22. Ersetzt das Requirement „Gruppenkennung ohne Matrikelnummer".

#### Scenario: Kennung eingeben
- **WHEN** die Nutzerin den Schritt zur Gruppenkennung öffnet
- **THEN** kann sie ihn durch Eingabe der vollständigen Kennung abschließen, ohne nach einer Matrikelnummer gefragt zu werden

#### Scenario: Kleinschreibung eingegeben
- **WHEN** die Nutzerin `c8` in das Textfeld eingibt
- **THEN** übernimmt das System die Eingabe als `C8`, ohne sie zurückzuweisen

## MODIFIED Requirements

### Requirement: Terminabruf nach Auswahl

Wenn mindestens ein Endpunkt gewählt ist, muss das System für jeden gewählten Endpunkt die zugehörigen Termine aller Fachsemester (INT-002, Capability `integrations`) über das eigene Backend abrufen und den Wochentagen zuordnen. Das Fachsemester eines Termins muss dabei aus dem Termin selbst entnommen werden, nicht aus einer vorherigen Auswahl. Herkunft: Alt: lib/areas/schedule/repositories/schedule_repository.dart, auf Endpunkte und `grade=*` umgestellt 2026-09-08; vormals SCHED-F-030; Bezug über das eigene Backend seit Change `fbws-datenannahme`, 2026-12-22 (ADR 0022). Die Live-Abfrage vom 2026-09-08 belegt, dass `grade=*` auch für Bachelor-Endpunkte trägt: `INPBPI/2` liefert 77 Termine, `INPBPI/*` liefert 126 mit den Fachsemestern 2, 4 und 6.

#### Scenario: Termine nach Auswahl
- **WHEN** mindestens ein Endpunkt gewählt ist
- **THEN** ruft das System je Endpunkt die Termine aller Fachsemester beim eigenen Backend ab und ordnet sie den Wochentagen zu

#### Scenario: Mehrere Endpunkte gewählt
- **WHEN** drei Endpunkte gewählt sind
- **THEN** führt das System drei Abrufe durch und vereinigt deren Termine zu einem Auswahlbestand

### Requirement: Eigener Schritt für die Gruppenkennung nach der Modulauswahl

Das System muss die Festlegung der Gruppenkennung als eigenen Schritt zwischen der Modulauswahl und dem Planungsmodus führen. Die Kennung wird dort von Hand eingegeben; die Einrichtung selbst verlangt danach allein die Wahl der Endpunkte. Herkunft: Recherche: Gerätetest (Issue #68), 2026-09-09, Ausgestaltung entschieden 2026-09-11. Erst nach der Modulauswahl steht ein von der Nutzerin selbst gewählter Terminbestand fest, gegen den die Rückmeldung während der Eingabe zählen kann (Requirement „Rückmeldung während der Eingabe der Gruppenkennung").

#### Scenario: Nach der Modulauswahl
- **WHEN** die Nutzerin die Modulauswahl abschließt
- **THEN** führt das System sie auf den Schritt zur Festlegung der Gruppenkennung, bevor der Planungsmodus erreichbar ist

#### Scenario: Einrichtung ohne Gruppenkennung
- **WHEN** die Nutzerin die Einrichtung der Endpunkte öffnet
- **THEN** verlangt das System dort keine Gruppenkennung

### Requirement: Hinweis bei Semesterwechsel

Wenn sich die über INT-001 gelieferte Endpunktliste gegenüber dem zuletzt gesehenen Stand ändert, muss das System die Nutzerin darauf hinweisen und ihr die Anpassung von Endpunktauswahl und Gruppenkennung anbieten. Der Hinweis darf keine Auswahl und keinen Planeintrag von sich aus verändern. Liegt noch kein gesehener Stand vor und besteht eine Einrichtung mit Endpunkten, muss das System die erste erfolgreich von INT-001 geladene, nicht leere Endpunktliste als Stand merken. Ohne Anmeldung findet kein Abgleich statt. Herkunft: Recherche: WhatsApp-Chat praktische-informatik-ws-23-24, 2026-08-25, auf Endpunkte umgestellt 2026-09-08; vormals SCHED-F-180. Der bisherige Anker — die Fachsemesterliste des gewählten Studiengangs — entfällt mit der Endpunktauswahl. Die Endpunktliste ist der bessere Anker: Zum Semesterbeginn wechseln die Blockwochen-Endpunkte sichtbar, und der bislang gar nicht abgedeckte Fall „ein gewählter Endpunkt existiert nicht mehr" wird mit erfasst.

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
- **WHEN** die Endpunktliste nicht aufgefrischt werden kann
- **THEN** zeigt das System keinen Hinweis und behält den gemerkten Stand

#### Scenario: Abgleich ohne Anmeldung
- **WHEN** der Stundenplan ohne Anmeldung geöffnet wird
- **THEN** zeigt das System keinen Hinweis und behält den gemerkten Stand

### Requirement: Zweckbestimmung eigener Termine

Eigene Termine dienen der Abbildung wiederkehrender Lehrveranstaltungen, die der FBWS nicht führt — etwa einer von einer lehrenden Person nebenher angebotenen Arbeitsgruppe oder eines Angebots, dessen Endpunkt keine verwertbaren Daten liefert. Das System darf sich nicht als allgemeiner Terminkalender darstellen und muss den Bedienweg zum Anlegen eigener Termine im Planungsmodus führen, nicht in der Wochenansicht. Ohne Anmeldung ist der Planungsmodus nicht erreichbar; dann muss es denselben Bedienweg auf der gesperrten Einrichtung anbieten. Herkunft: NEU, entschieden 2026-09-08; Weg ohne Anmeldung ergänzt im Change `fbws-datenannahme`, 2026-12-22. Die Zweckbestimmung fehlte bislang in der Capability, weshalb die Anforderungen zu eigenen Terminen offenließen, ob private Termine dazugehören. Sie tun es nicht.

#### Scenario: Bedienweg zum Anlegen
- **WHEN** die Nutzerin einen eigenen Termin anlegen will
- **THEN** bietet das System den Bedienweg dazu im Planungsmodus an

#### Scenario: Anlegen ohne Anmeldung
- **WHEN** eine Person ohne Anmeldung die Einrichtung öffnet
- **THEN** bietet das System dort neben der Anmeldung das Anlegen eines eigenen Termins an

## REMOVED Requirements

### Requirement: Rückfallliste bei Studiengangsabruf

**Reason**: Die App bezieht die Liste nur noch vom eigenen Backend. Ist es nicht erreichbar, ist es auch dessen Rückfallliste nicht.

**Migration**: Requirement „Letzter Stand des Lehrangebots bei Ausfall".

### Requirement: Ermittlung der Gruppenkennung über Matrikelnummer

**Reason**: Die Ermittlung setzte den unmittelbaren Zugriff der App auf INT-019 voraus, der von außerhalb der Hochschule nicht mehr besteht. Über das eigene Backend müsste es Matrikelnummern verarbeiten (ADR 0022).

**Migration**: Requirement „Eingabe der Gruppenkennung von Hand".

### Requirement: Bestätigung der ermittelten Gruppenkennung

**Reason**: Die Ermittlung setzte den unmittelbaren Zugriff der App auf INT-019 voraus, der von außerhalb der Hochschule nicht mehr besteht. Über das eigene Backend müsste es Matrikelnummern verarbeiten (ADR 0022).

**Migration**: Requirement „Eingabe der Gruppenkennung von Hand".

### Requirement: Keine Speicherung der Matrikelnummer

**Reason**: Die App fragt keine Matrikelnummer mehr ab. Das Verbot steht jetzt im Requirement „Eingabe der Gruppenkennung von Hand".

**Migration**: Keine.

### Requirement: Gruppenkennung ohne Matrikelnummer

**Reason**: Die Ermittlung setzte den unmittelbaren Zugriff der App auf INT-019 voraus, der von außerhalb der Hochschule nicht mehr besteht. Über das eigene Backend müsste es Matrikelnummern verarbeiten (ADR 0022).

**Migration**: Requirement „Eingabe der Gruppenkennung von Hand".
