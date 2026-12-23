## ADDED Requirements

### Requirement: INT-021 — FBWS-Web-API (Stundenplan und Räume)

Das System muss Studiengänge, Termine und Raumbelegung des Fachbereichs über die JSON-Schnittstelle der Stundenplan-Website beziehen. Sie löst INT-001, INT-002 und INT-009 als Quelle ab; nur der Abrufdienst (Capability `fetch-service`) spricht sie an. Herkunft: Recherche: Anleitung des Fachbereichs und eigene Abrufe aus dem Hochschulnetz, 2026-12-22.

**Aufruf**
```
GET https://ws.inf.fh-dortmund.de/fbws/timetable                                       Sitzung
GET .../fbws/timetable/api/courses                                                     Studiengänge
GET .../fbws/timetable/api/courses/{key}/{grade}/events?set=*                          Wochenplan
GET .../fbws/rooms/api/{raum}/events?from=JJJJ-MM-TT&to=JJJJ-MM-TT                      Raumtermine
```

**Sitzung.** Die Seite `/fbws/timetable` setzt ein Cookie, das 12 Stunden gilt. Die übrigen Aufrufe verlangen es zusammen mit demselben `User-Agent`, sonst antworten sie mit 401 `session.required`.

**Grenzen.** 300 Aufrufe je Minute und IP-Adresse, darüber 429 `rate_limited`. Raumtermine höchstens 31 Tage je Aufruf. Kein CORS.

**Studiengänge.** Liste aus `key`, `name`, `po` (Zeichenkette, `null` oder `"NULL"`), `grades` (Zahlen, oder `"*"` für alle Fachsemester) und `variants`.

**Wochenplan.** Objekt mit `events`. `set=*` liefert alle Gruppen.

| Feld | Bedeutung |
|---|---|
| `courseId` | Modulnummer |
| `name`, `courseType`, `studentSet`, `note` | wie INT-002 |
| `weekday` | `Mon` bis `Sun` |
| `timeBegin`, `timeEnd` | `HHMM`, ohne führende Null (`920`) |
| `roomId`, `roomName` | `A.3.03` und `EFS42 A.3.03`; `roomId` `*` ohne feste Zuordnung |
| `lecturerName`, `lecturerSurname` | Lehrende |
| `grade`, `examinationReg` | Fachsemester (Zahl), Prüfungsordnung |
| `dateBegin`, `dateEnd` | Gültigkeitszeitraum in Unix-Sekunden |
| `periods` | bei Blockveranstaltungen Zeiträume `{begin, end}`; nicht ausgewertet |

**Raumtermine.** `{raum}` ist `roomName` mit Bindestrich statt Leerzeichen, etwa `EFS42-A.3.03`. Antwort `{room, events}`. `room` nennt `name` und `building`. Jeder Termin trägt `date` (`JJJJ-MM-TT`), `time_begin` und `time_end` (`HH:MM`), `name`, `type`, `course_type`, `group`, `lecturer` und `note`. Es sind Einzeltermine; Feiertage, Verlegungen und Ausfälle sind berücksichtigt. Zusammengelegte Veranstaltungen stehen in einem Termin, `name` und `group` dann mit ` | ` getrennt.

**Fehler.** `{"detail": {"code", "message", "params"}}`. Ausgewertet werden `session.required` (401), `rate_limited` (429) und `room.not_found` (404).

**Nicht belegt.** Eine Liste aller Räume gibt es nicht. Offen ist, wie Prüfungen gekennzeichnet sind und ob Termine ohne feste Raumzuordnung bei den im Namen genannten Räumen erscheinen.

**Authentifizierung:** keine, aber nur aus dem Hochschulnetz. **Eigentümer/Betreiber:** Fachbereich Informatik, FH Dortmund. **Verfügbarkeit:** nicht zugesagt.

**Cache-Regel:** stündlicher Abruf, letzter Stand im Backend.

**Risiko:** mittel; ohne Versionierung, unbekannte Felder sind zu ignorieren.

#### Scenario: Aufruf ohne Sitzung
- **WHEN** ein Endpunkt ohne gültiges Cookie aufgerufen wird
- **THEN** antwortet die Quelle mit 401 und dem Code `session.required`

#### Scenario: Studiengang ohne Prüfungsordnung
- **WHEN** `po` den Wert `null` oder `"NULL"` trägt
- **THEN** gilt der Studiengang als Angebot ohne Prüfungsordnung

#### Scenario: Zeitraum länger als 31 Tage
- **WHEN** Raumtermine für mehr als 31 Tage benötigt werden
- **THEN** sind sie in mehreren Aufrufen abzurufen
