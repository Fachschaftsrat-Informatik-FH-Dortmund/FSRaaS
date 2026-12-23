## ADDED Requirements

### Requirement: Annahme von Hochschuldaten nur mit eigenem Schlüssel

Das System muss Lieferungen des Abrufdienstes nur mit einem eigens dafür bestimmten Schlüssel annehmen. Der Schlüssel darf ausschließlich zum Liefern berechtigen, nicht zum Lesen; umgekehrt darf kein Benutzerkonto, auch keine Verwaltungsrolle, zum Liefern berechtigen. Das Backend muss ihn nur als Hash halten und zeitkonstant vergleichen. Ist kein Hash konfiguriert, muss es jede Lieferung abweisen. Herkunft: NEU, Change `fbws-datenannahme`, 2026-12-22 (ADR 0022).

#### Scenario: Falscher Schlüssel
- **WHEN** eine Lieferung ohne oder mit falschem Schlüssel eingeht
- **THEN** antwortet das Backend mit 401 und dem Code `schluessel_ungueltig` und ändert nichts

#### Scenario: Schlüssel zum Lesen verwendet
- **WHEN** mit dem Schlüssel des Abrufdienstes Raumdaten abgerufen werden
- **THEN** antwortet das Backend mit 401

#### Scenario: Benutzerkonto liefert
- **WHEN** eine angemeldete Person mit Verwaltungsrolle ohne Schlüssel liefert
- **THEN** antwortet das Backend mit 401

#### Scenario: Kein Schlüssel konfiguriert
- **WHEN** auf dem Server kein Hash hinterlegt ist
- **THEN** weist das Backend jede Lieferung ab, auch eine mit leerem Schlüssel

### Requirement: Raumtermine des Abrufdienstes annehmen

Das System muss die Raumtermine (INT-009) als vollständige Lieferung des Abrufdienstes annehmen und der App ausschließlich aus dem eigenen Zwischenspeicher ausliefern. Eine Lieferung muss mindestens 183 Tage ab dem laufenden Tag (Ortszeit Europe/Berlin) abdecken; für die Raumsuche übernimmt das System davon die ersten 28 Tage. Raumtermine, Räume und Prüfungsbestand muss es gemeinsam ersetzen oder gar nicht. Abweisen muss es mit 422 und dem Code `lieferung_unplausibel` eine Lieferung, die den Zeitraum nicht abdeckt, keine Räume nennt, keinen Termin enthält, obwohl der Zwischenspeicher Termine führt, einen Abrufzeitpunkt in der Zukunft trägt oder älter ist als der vorhandene Stand. Herkunft: NEU, Change `fbws-datenannahme`, 2026-12-22 (ADR 0022). Zuordnung des Raums aus dem Namensfeld: Recherche: INT-009-Spike, 2026-09-07. Ersetzt das Requirement „Raumtermine über Platzhalter-Aufruf beziehen" (vormals API-F-045).

#### Scenario: Vollständige Lieferung
- **WHEN** eine plausible Lieferung eingeht
- **THEN** ersetzt sie den Zwischenspeicher, und der Stand trägt den Abrufzeitpunkt der Lieferung

#### Scenario: Zeitraum zu kurz
- **WHEN** eine Lieferung weniger als 183 Tage abdeckt oder erst nach dem laufenden Tag beginnt
- **THEN** weist das Backend sie ab und behält den bisherigen Bestand

#### Scenario: Leere Lieferung bei gefülltem Zwischenspeicher
- **WHEN** eine Lieferung keinen Termin enthält, der Zwischenspeicher aber Termine führt
- **THEN** weist das Backend sie ab und behält den bisherigen Bestand

#### Scenario: Ältere Lieferung
- **WHEN** eine Lieferung mit einem früheren Abrufzeitpunkt als dem des vorhandenen Stands eingeht
- **THEN** weist das Backend sie ab

#### Scenario: Raum aus dem Namensfeld
- **WHEN** ein gelieferter Termin die Raumkennung `*` trägt und seine Bezeichnung einen oder mehrere Räume nennt
- **THEN** gilt jeder dieser Räume zur Terminzeit als belegt

#### Scenario: Termin ohne auswertbare Zeitangabe
- **WHEN** ein gelieferter Termin nicht nach seinem Beginn endet oder eine unmögliche Uhrzeit trägt
- **THEN** überspringt das System ihn, protokolliert den Vorfall und übernimmt die übrigen

#### Scenario: Zeitumstellung
- **WHEN** Termine vor und nach der Umstellung auf Sommerzeit um 10:00 Uhr beginnen
- **THEN** liefert das Backend beide mit 10:00 Uhr Ortszeit aus

### Requirement: Stundenplandaten annehmen und ausliefern

Das System muss Studiengänge und ihre Termine (INT-001, INT-002) als vollständige Lieferung des Abrufdienstes annehmen und Berechtigten ausliefern: die Liste der Studiengänge und je Studiengang alle Termine sämtlicher Fachsemester und Gruppen. Abweisen muss es mit 422 und dem Code `lieferung_unplausibel` eine Lieferung ohne Studiengänge, mit doppelten Kurznamen, ohne einen einzigen Termin bei gefülltem Bestand, mit einem Abrufzeitpunkt in der Zukunft oder einem älteren als dem des vorhandenen Stands. Vor der ersten Lieferung muss es mit einem Fehler antworten statt mit einer leeren Liste. Herkunft: NEU, Change `fbws-datenannahme`, 2026-12-22 (ADR 0022). Ersetzt das Requirement „Rückfallliste der Studiengänge".

#### Scenario: Studiengänge abrufen
- **WHEN** eine berechtigte Person die Studiengänge abruft
- **THEN** erhält sie alle gelieferten Studiengänge mit Prüfungsordnung, Fachsemestern und dem Alter des Bestands

#### Scenario: Termine eines Studiengangs
- **WHEN** eine berechtigte Person die Termine eines Studiengangs abruft
- **THEN** erhält sie die Termine aller Fachsemester und Gruppen, ohne dass das Backend ihre Gruppe erfährt

#### Scenario: Studiengang ohne Termine
- **WHEN** ein gelieferter Studiengang im laufenden Semester keine Termine hat
- **THEN** antwortet das Backend mit einer leeren Terminliste, nicht mit einem Fehler

#### Scenario: Unbekannter Studiengang
- **WHEN** die Termine eines nicht gelieferten Studiengangs abgerufen werden
- **THEN** antwortet das Backend mit 404 und dem Code `studiengang_unbekannt`

#### Scenario: Noch keine Lieferung
- **WHEN** vor der ersten Lieferung Studiengänge oder Termine abgerufen werden
- **THEN** antwortet das Backend mit 503 und dem Code `stundenplan_nicht_verfuegbar`

#### Scenario: Lieferung ohne Termine
- **WHEN** eine Lieferung keinen einzigen Termin enthält, der Bestand aber Termine führt
- **THEN** weist das Backend sie ab und behält den bisherigen Bestand

### Requirement: Ausbleibende Lieferungen erkennen

Das System muss die Quelle als nicht erreichbar ausweisen, sobald die letzte Lieferung älter als drei Stunden ist, und den letzten Stand mit dessen Zeitpunkt weiter ausliefern. Ist sie älter als 24 Stunden, muss es das als Fehler protokollieren und im Health-Check als fehlgeschlagen melden. Solange kein Schlüssel konfiguriert ist, gilt das Ausbleiben nicht als Fehler. Herkunft: NEU, Change `fbws-datenannahme`, 2026-12-22 (ADR 0022).

#### Scenario: Abrufdienst fällt kurz aus
- **WHEN** die letzte Lieferung vier Stunden alt ist
- **THEN** liefert das Backend den letzten Stand mit dessen Zeitpunkt und dem Hinweis, dass die Quelle zuletzt nicht erreichbar war

#### Scenario: Abrufdienst fällt länger aus
- **WHEN** die letzte Lieferung älter als 24 Stunden ist
- **THEN** meldet der Health-Check die Annahme als fehlgeschlagen, und das Backend protokolliert einen Fehler

#### Scenario: Annahme noch nicht eingerichtet
- **WHEN** kein Schlüssel konfiguriert ist
- **THEN** meldet der Health-Check keinen Fehler der Annahme

## MODIFIED Requirements

### Requirement: Ableitung des Prüfungsbestands aus dem Raumplan

Das System muss aus dem Raumplan (INT-009, siehe Capability `integrations`) die Prüfungstermine ableiten und als eigenen Bestand führen. Als Prüfung gilt ein Eintrag, dessen Bezeichnung mit dem Wort „Prüfung" oder „Prüfungen" beginnt; folgt sie dem Muster `Prüfung <Modulnummer> <Bezeichnung>`, werden Modulnummer und Bezeichnung daraus herausgelöst. Raum, Datum und Uhrzeit werden aus den übrigen Feldern übernommen. Der so gewonnene Bestand ist **nachweislich unvollständig** und deckt rund 70 % des offiziellen Prüfungsplans ab; das System muss diese Unvollständigkeit an den Bestand knüpfen, damit die App sie ausweisen kann. Herkunft: NEU, entschieden 2026-09-06; Vollständigkeit und Vorlauf vermessen im INT-009-Spike, 2026-09-07; Abrufzeitraum, Zusammenführung je Prüfung und Form des Unvollständigkeitshinweises festgelegt im Change `pruefungsbestand-aus-raumplan`, 2026-11-26. Ersetzt den entfallenen Excel-Import (vormals API-F-180).

Der Spike hat die tragende Annahme zur Hälfte bestätigt und zur Hälfte widerlegt. Bestätigt: Die Termine stehen rechtzeitig — im Median 55 Tage vor der Prüfung, bei 87 % der Einträge mindestens 42 Tage —, und wo ein Modul geführt wird, stimmt der Prüfungstag in 61 von 64 Fällen exakt mit dem offiziellen Plan überein. Widerlegt: Von 91 Modulen des Prüfungsplans SoSe 2026 fehlen 27, bis auf zwei Ausnahmen sämtlich wirtschaftswissenschaftliche Module der Studiengänge Wirtschaftsinformatik. Für diese Studiengänge fehlt damit ein erheblicher Teil des Prüfungsplans.

**Entschieden 2026-09-10: Die Lücke wird hingenommen und ausgewiesen, keine Excel-Reaktivierung.** Ursache ist strukturell, nicht behebbar: Ein Teil der wirtschaftswissenschaftlichen Prüfungen findet außerhalb der FB4-eigenen Gebäude statt und wird dort nicht über den vom Fachbereich Informatik geführten Raumplan gebucht — INT-009 kann diese Termine deshalb grundsätzlich nicht enthalten, unabhängig von Namensmuster oder Zeitraum. Eine Reaktivierung des entfallenen Excel-Imports (INT-013) würde genau die jährlich wechselnde Freiwilligen-Abhängigkeit zurückholen, deren Wegfall der Grund für dessen Abschaffung war (Entscheidung 2026-09-06) — für eine Lücke, die dadurch ohnehin nicht vollständig geschlossen würde.

**Zeitraum (2026-11-26, Bezug geändert 2026-12-22).** Der Prüfungsbestand entsteht aus derselben Lieferung wie die Raumtermine, aber über deren vollen Zeitraum von mindestens 183 Tagen ab Beginn des laufenden Tages (Ortszeit Europe/Berlin). Grund: Prüfungen stehen im Median 55 Tage vorher im Raumplan, die Anmeldefrist endet rund sieben Wochen vor der ersten Prüfung — ein 28-Tage-Fenster zeigte jede Prüfung erst nach Anmeldeschluss. Wird eine Lieferung abgewiesen, bleibt auch der Prüfungsbestand unverändert. Die gemessene Abdeckung stammt aus der früheren Schnittstelle und ist an der neuen nachzumessen.

**Eine Prüfung, nicht ein Raum, ist die Einheit.** Einträge mit derselben Bezeichnung und demselben Beginn und Ende sind eine Prüfung in mehreren Räumen und werden zu einem Prüfungstermin mit der Liste ihrer Räume zusammengeführt. Für die Raumkennung gilt die Auflösung des Zwischenspeichers: Steht dort der Pseudoraum `*`, werden die Räume aus dem Namensfeld gelesen. Findet sich kein Raum, bleibt die Raumliste leer — die Prüfung bleibt im Bestand.

**Form des Unvollständigkeitshinweises.** Jede Auslieferung des Bestands trägt maschinenlesbar, dass er aus dem Raumplan abgeleitet und nicht vollständig ist, und nennt die zuletzt gemessene Abdeckung samt Messdatum. Ein Fließtext wird nicht ausgeliefert; die App formuliert den Hinweis in der Oberflächensprache. Der Hinweis hängt nicht davon ab, ob der Bestand gerade leer ist oder Einträge führt.

#### Scenario: Prüfungseintrag im Raumplan
- **WHEN** der Raumplan einen Eintrag mit dem Namensmuster `Prüfung <Modulnummer> <Bezeichnung>` enthält
- **THEN** führt das Backend ihn im Prüfungsbestand mit Modulnummer, Bezeichnung, Raum, Datum und Uhrzeit

#### Scenario: Nicht auflösbares Namensmuster
- **WHEN** ein Eintrag als Prüfung erkennbar ist, sein Name aber keine Modulnummer nach dem Muster hergibt — etwa `Prüfung Softwaretechnik 2` oder ein Eintrag im Plural mit zwei Modulnummern
- **THEN** führt das Backend ihn als Prüfung ohne Modulbezug im Bestand und protokolliert den Vorfall (SEC-F-060), statt ihn zu verwerfen

#### Scenario: Unvollständigkeit ist Teil des Bestands
- **WHEN** das Backend den Prüfungsbestand ausliefert
- **THEN** weist es ihn als abgeleitet und unvollständig aus, mit gemessener Abdeckung und Messdatum, damit die App die Nutzerin nicht im Glauben lässt, sie sehe den vollständigen Prüfungsplan

#### Scenario: Prüfung mit Vorlauf
- **WHEN** eine Prüfung mehr als 28 und weniger als 183 Tage in der Zukunft im Raumplan steht
- **THEN** führt das Backend sie im Prüfungsbestand

#### Scenario: Prüfung in mehreren Räumen
- **WHEN** der Raumplan dieselbe Prüfung zur selben Zeit in mehreren Räumen führt, als getrennte Einträge oder als ein Eintrag mit mehreren Räumen im Namensfeld
- **THEN** führt das Backend sie als einen Prüfungstermin mit allen Räumen

#### Scenario: Prüfung ohne Raumangabe
- **WHEN** ein Prüfungseintrag weder eine echte Raumkennung trägt noch im Namensfeld einen Raum nennt
- **THEN** führt das Backend ihn mit leerer Raumliste im Bestand, statt ihn zu verwerfen

#### Scenario: Verdächtige Antwort beim Prüfungsabruf
- **WHEN** eine Raumplan-Lieferung abgewiesen wird
- **THEN** behält das System den bisherigen Prüfungsbestand

## REMOVED Requirements

### Requirement: Raumtermine über Platzhalter-Aufruf beziehen

**Reason**: Das Backend erreicht die Quelle nicht mehr selbst; ein Abrufdienst in der Hochschule liefert die Daten (ADR 0022).

**Migration**: Requirement „Raumtermine des Abrufdienstes annehmen".

### Requirement: Rückfallliste der Studiengänge

**Reason**: Das Backend ist die einzige Quelle der App; eine zweite, von Hand gepflegte Liste daneben veraltete unbemerkt.

**Migration**: Requirement „Stundenplandaten annehmen und ausliefern".
