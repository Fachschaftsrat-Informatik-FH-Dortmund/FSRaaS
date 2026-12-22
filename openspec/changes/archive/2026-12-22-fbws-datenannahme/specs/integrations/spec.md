## MODIFIED Requirements

### Requirement: INT-001 — FBWS Studiengänge

Das System muss die Liste der Studiengänge des Fachbereichs mit ihren Fachsemestern (`grades`) über den FBWS-Endpunkt laden. Grundlage für die Auswahl von Studiengang und Semester im Stundenplan und für die vollständige Iteration aller Studiengang/Semester-Kombinationen, die die Raumsuche (INT-008) benötigt. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/schedule/repositories/course_info_repository.dart, Feld `po` und Bestandsaufnahme ergänzt über eine Live-Abfrage am 2026-09-08.

**Aufruf**
```
GET https://ws.inf.fh-dortmund.de/timetable/current/rest/CourseOfStudy/?Accept=application/json
```
Keine Parameter außer dem festen Query-String `Accept=application/json`.

**Pfadkorrektur (2026-08-25).** Bis zur Auswertung des Android-Quellcodes war hier der Pfad `/fbws/current/rest/...` dokumentiert, wie ihn die Flutter-Alt-App verwendet. Die Android-Alt-App ruft dieselben Ressourcen unter `/timetable/current/rest/...` ab (`retrofit/TimetableApi.java`) — derselbe Pfad, unter dem auch INT-009 liegt. Eine Live-Abfrage am 2026-08-25 bestätigt, dass `/timetable/`-Pfad **über HTTPS** mit Status 200 antwortet. INT-001, INT-002 und INT-009 sind damit drei Ressourcen **eines** Dienstes unter einem gemeinsamen Pfadpräfix, nicht zwei getrennte Systeme. Für die Neuentwicklung gilt einheitlich `/timetable/`; der `/fbws/`-Pfad wird nicht weiterverwendet.

Hinweis zum Transport: Die Android-Alt-App spricht diesen Dienst über `http://` an (`module/NetworkModule.java`, `baseUrl("http://ws.inf.fh-dortmund.de/")`). Die Live-Abfrage am 2026-08-25 zeigt, dass `https://` einwandfrei funktioniert — der unverschlüsselte Aufruf ist somit kein technischer Zwang, sondern ein Altlastenbefund. Für die Neuentwicklung gilt Capability `security-and-privacy`, Requirement zu zwingendem TLS, ohne Ausnahme.

**Antwortstruktur**
Die Antwort ist ein JSON-**Objekt** (Map von Schlüssel auf Studiengangsdatensatz), keine Liste. Auszuwerten sind die Werte dieser Map. Einträge, bei denen `grades` `null` ist, werden verworfen (so verfährt bereits die Alt-App).

| Feld | Typ | Bedeutung |
|---|---|---|
| `name` | String | Klarname des Studiengangs |
| `sname` | String | Kurzname; wird als Pfadsegment in INT-002 verwendet |
| `grades` | Liste von Objekten mit Feld `grade` | Fachsemester dieses Studiengangs |
| `po` | String oder `null` | Prüfungsordnung des Studiengangs, z. B. `2019`. Bei Angeboten ohne Prüfungsordnung (Blockwochen, Tutorien, Seminare, Wahlpflicht) `null`. **Achtung:** Der Wert `"NULL"` kommt als Zeichenkette vor (`FemINF`) und ist wie `null` zu behandeln |

**Live-Verifikation 2026-09-08 (Feldbestand und Umfang).** Abruf der vollständigen Liste: 25 Einträge. Die vorige Fassung dieser Tabelle führte drei Felder; der Endpunkt liefert zusätzlich `po` (oben ergänzt) sowie je `grades`-Eintrag ein Feld `modified` (Unix-Sekunden, Bedeutung nicht untersucht). Vier Einträge (`INDB`, `INPB`, `STDBSW`, `STDBSY`) tragen weder `name` noch `grades` und werden nach der Verwerfregel oben ausgesondert; zwei davon führen stattdessen ein Feld `descriptionDirectoryVariants`, das für die App ohne Belang ist.

**Befund: Die Liste führt nicht nur Studiengänge (2026-09-08).** Von den 21 verwertbaren Einträgen sind dreizehn Studiengänge; die übrigen acht sind Lehrangebote anderer Art — drei Blockwochen (`Blockwoche1` bis `Blockwoche3`), zwei Tutorien-Angebote (`TUPB`, `FemINF`), die Bachelorseminare (`SMPB`), die Wahlpflichtsammlung (`WFPB`) und Wiederholungsangebote (`QDL`). Die Capability `schedule` führt sie deshalb gemeinsam als „Endpunkte des Lehrangebots" und leitet ihre Gruppierung aus `po`, `sname` und `name` ab.

**Authentifizierung:** Keine. **Eigentümer/Betreiber:** Fachbereich Informatik, FH Dortmund (Betrieb von `ws.inf.fh-dortmund.de`). **Verfügbarkeit:** Nicht dokumentiert, kein bekanntes SLA.

**Cache-Regel (Vorschlag):** Innerhalb einer App-Sitzung einmalig laden und im Speicher vorhalten (Alt-App-Verhalten). Für die Neuentwicklung zusätzlich geräteseitig mit Ablaufzeit von einem Tag persistieren, da sich Studiengänge und Semesterlisten selten ändern.

**Risiko:** Keine erkennbare Versionierung; das Pfadsegment `current` deutet auf einen serverseitig wechselnden Bezug zum aktuellen Semester hin, dessen genaues Umschaltverhalten unbekannt ist.

**Ersatzoption:** Keine bekannte Alternativquelle. Bei Ausfall: zuletzt gecachte Liste weiterverwenden, Hinweis auf mögliche Veraltung anzeigen.

**Befund 2026-11-27: nicht mehr öffentlich abrufbar.** Spätestens an diesem Tag antwortet `CourseOfStudy/?Accept=application/json` mit **404**; nachgeprüft am 2026-12-03, unverändert 404 (`text/plain`). Der Fachbereich hat den Dienst hinter einen Authentifizierungs-Proxy mit Anmeldung über das Entra ID der Hochschule gelegt. Ein Zugang über eine Entra-Anwendungsberechtigung ist bei der Hochschul-IT angefragt; die Antwort steht aus. Alles Obige beschreibt den Stand vor diesem Tag; die Angabe „Authentifizierung: Keine" gilt nicht mehr.

**Status:** Seit spätestens 2026-11-27 ausgefallen, Zugang offen.

**Bezug seit 2026-12-22 (ADR 0022).** Die oben beschriebene Schnittstelle gibt es nicht mehr. Der Nachfolger ist nur im Netz der Hochschule erreichbar; ihn ruft allein der Abrufdienst ab und liefert den Bestand an das eigene Backend (`PUT /annahme/…`, `api-contract.yaml`). Weder App noch Backend sprechen den FBWS selbst an.

#### Scenario: Studiengangsliste erfolgreich geladen
- **WHEN** der Abrufdienst den Endpunkt über HTTPS mit `Accept=application/json` abruft
- **THEN** liefert das System eine ausgewertete Liste der Studiengänge mit Kurzname und Fachsemestern, Einträge mit `grades: null` verworfen

#### Scenario: Prüfungsordnung ausgewertet
- **WHEN** ein Eintrag ein Feld `po` mit einem Jahreswert trägt
- **THEN** wertet das System es als Prüfungsordnung aus und behandelt sowohl `null` als auch die Zeichenkette `"NULL"` als „keine Prüfungsordnung"

### Requirement: INT-002 — FBWS Termine

Das System muss die Veranstaltungstermine eines Studiengang/Semester-Paars über den FBWS-Endpunkt laden. Grundlage für den Stundenplan und, über die Vereinigung aller Kombinationen, für die Raumbelegung in der Raumsuche. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/schedule/repositories/schedule_repository.dart, `grade=*`-Befund und zwei `courseType`-Werte ergänzt über eine Live-Abfrage am 2026-09-08.

**Aufruf**
```
GET https://ws.inf.fh-dortmund.de/timetable/current/rest/CourseOfStudy/{sname}/{grade}/Events?Accept=application/json&studentSet=*
```
(Pfadkorrektur `/fbws/` → `/timetable/` wie bei INT-001, siehe dort.)
`{sname}` ist der Kurzname aus INT-001, `{grade}` das Fachsemester. `studentSet=*` fordert Termine aller Gruppen an; die Filterung auf eine einzelne Gruppenkennung erfolgt clientseitig (siehe `specs/product/glossary.md`, Begriff `studentSet`).

**Antwortstruktur**
Die Antwort ist eine JSON-**Liste**.

| Feld | Typ | Bedeutung |
|---|---|---|
| `name` | String | Bezeichnung der Veranstaltung; bei `WFPB` zusätzlich die zulässigen Studiengänge als `[StgPO: …]` im Text |
| `courseId` | String | **Modulnummer des Fachbereichs**, z. B. `42012`; identisch mit der Modul-Nr. im Curricula-Bestand und mit `courseId` in INT-009. Kann leer sein |
| `courseType` | String | Veranstaltungsart, siehe `specs/product/glossary.md`. Beobachtete Werte: `V`, `Ü`, `ÜPP`, `P`, `SV`, `T`, `PR` (Blockwochen), `S` (Seminare) |
| `eventType` | String | `Course` für Lehrveranstaltungen; siehe INT-009 für den zweiten Wert `Event` |
| `courseOfStudy` | String | Kurzname des Studiengangs, entspricht `{sname}` |
| `examinationReg` | String | Prüfungsordnung, z. B. `2019 84 079 PR`; bei Wahlpflicht oft mit Suffix ` WP`, aber uneinheitlich |
| `termId` | String | Semesterkennung, z. B. `SS 26` |
| `grade` | String oder Zahl | Fachsemester des Eintrags; bei `WFPB` durchgängig `0` |
| `description` | String oder null | Freitext, meist leer |
| `note` | String oder null | Bemerkung, meist leer; anzeigbar |
| `lecturerId` | String | Kennung der lehrenden Person |
| `lecturerName` | String | Name der lehrenden Person |
| `lecturerSurname` | String | Nachname der lehrenden Person |
| `studentSet` | String | Gültigkeitsbereich für Studierendengruppen, siehe `specs/product/glossary.md` und den Formen-Befund unten |
| `timeBegin` | Zahl oder String, Format `HHmm` | Beginnzeit; **linksseitig mit `0` auf vier Stellen aufzufüllen** (aus `800` wird `0800`) |
| `timeEnd` | Zahl oder String, Format `HHmm` | Endzeit; gleiche Auffüllregel wie `timeBegin` |
| `dateBegin` | Zahl (Unix-Sekunden) | Beginn des Gültigkeitszeitraums der Veranstaltung |
| `dateEnd` | Zahl (Unix-Sekunden) | Ende des Gültigkeitszeitraums |
| `timestampBegin` | Zahl (Unix-Sekunden) | Erster tatsächlicher Terminzeitpunkt |
| `timestampEnd` | Zahl (Unix-Sekunden) | Letzter tatsächlicher Terminzeitpunkt |
| `timeSlotBegin` | Zahl oder null | Index des Zeitrasters, Bedeutung nicht untersucht |
| `timeSlotDuration` | Zahl oder null | Länge in Zeitrastereinheiten, Bedeutung nicht untersucht |
| `timeSlotColum` | Zahl | Spaltenindex im Zeitraster (Schreibweise so im Original), Bedeutung nicht untersucht |
| `interval` | String | Rhythmus; im geprüften Bestand ausnahmslos `"weekly"`. **Achtung:** INT-009 führt dasselbe Feld als **Zahl** |
| `weekday` | String | Wochentag als englisches Dreibuchstaben-Kürzel: `Mon`, `Tue`, `Wed`, `Thu`, `Fri` — im gesamten geprüften Bestand keine Wochenendwerte |
| `roomId` | String | Kennung des Raums |
| `id` | String oder Zahl | Satzkennung; in INT-002 leer beobachtet |

**Live-Verifikation 2026-09-04 (Feldbestand).** Abruf von `INPBPI/2` (121 Einträge) und `WFPB/*` (161 Einträge). Die vorige Fassung dieser Tabelle führte neun Felder; tatsächlich liefert der Endpunkt die oben vollständig aufgenommenen 26. Drei Korrekturen sind für die Feature-Capabilities erheblich:

| Korrektur | Auswirkung |
|---|---|
| `courseId` ist vorhanden | Die Annahme in Capability `schedule`, INT-002 und INT-009 teilten keine gemeinsame Veranstaltungskennung, ist widerlegt. Das Requirement zur Abgleichslogik nutzt `courseId` als vorrangigen Schlüssel |
| `dateBegin`/`dateEnd` sind vorhanden | Der Gültigkeitszeitraum je Veranstaltung ist bekannt; ein Plan mit echtem Datumsbezug braucht dafür keine zusätzliche Quelle |
| `grades` je Studiengang sind grob | INT-001 liefert für die Bachelor-Studiengänge nur `2`, `4`, `6` (bzw. `*`), nicht jedes Fachsemester einzeln |

**Befund zu den `studentSet`-Formen (2026-09-04).** Der Bestand `INPBPI/2` führt 21 verschiedene Werte: `A-P`, `M-N`, `I-J`, `K-L`, `O-P`, `E-F`, `C-D`, `A-B`, `G-H`, `G-I`, `K-M`, `N-P`, `C5-E`, `M5-P`, `J-M4`, `H5-J`, `F-H4`, `A`, `B`, `C`, `D`. Bereiche ohne Zahlen an beiden Grenzen sind der Normalfall, Einzelwerte bestehen aus einem Buchstaben ohne Zahl, gemischte Grenzen kommen vor. Die Wildcard `*` trat im gesamten geprüften Bestand **nicht** als Feldwert auf — sie bleibt als Abrufparameter bestehen. Die Zuordnungsregeln in Capability `schedule` tragen alle beobachteten Formen.

**Live-Verifikation 2026-09-08 (`grade=*` und `courseType`).** Zwei Befunde:

`grade=*` trägt auch für Bachelor-Endpunkte. Bislang war angenommen, die Wildcard sei der Sonderweg für `WFPB`. Der Abruf `INPBPI/2` liefert 77 Termine, `INPBPI/*` liefert 126 — mit den Fachsemestern `2`, `4` und `6`, jeder Termin mit eigenem `grade`-Feld. Die groben `grades` aus INT-001 lassen sich damit in **einem** Abruf je Endpunkt einholen statt in einem je Fachsemester. Die Capability `schedule` nutzt das, um die Fachsemesterfrage aus der Einrichtung zu entfernen.

Endpunkte, deren INT-001-`grades` nur `*` enthält, liefern durchgängig `grade: 0` — geprüft für `INPM`, `Blockwoche1`, `TUPB`, `SMPB`, `FemINF`, `QDL` und `WFPB`. Das betrifft **auch die Master-Studiengänge**, nicht nur die Sammelkategorien; eine Gliederung nach Fachsemester trägt dort nicht.

Der `courseType`-Bestand ist größer als bisher geführt: `PR` tritt in `Blockwoche1` auf (5 von 30 Terminen), `S` in `SMPB` (8 von 8). Beide sind oben ergänzt; die Capability `schedule` darf keine abgeschlossene Werteliste voraussetzen.

**Befund: Blockwochen-Termine geben sich als wöchentliche Semestertermine aus (2026-09-08).** Der Endpunkt `Blockwoche1` heißt `Blockwoche 1 (13.04.-17.04.2026)`, seine Termine liefern jedoch:

| Feld | Wert | erwartet wäre |
|---|---|---|
| `dateBegin` / `dateEnd` | 25.05.2026 / 25.07.2026 | 13.04.2026 / 17.04.2026 |
| `timestampBegin` / `timestampEnd` | 24.05.2026 / 24.07.2026 | ebenso |
| `interval` | `weekly` | ein einmaliger Block |

Die Werte sind identisch mit denen der regulären Veranstaltungen desselben Semesters. Der tatsächliche Zeitraum einer Blockwoche steht **ausschließlich als Fließtext im `name` des Endpunkts** (INT-001) und in keinem auswertbaren Feld. Wer die gelieferten Felder unbesehen übernimmt, führt eine Blockwoche als wöchentliche Veranstaltung über das gesamte Semester und erzeugt damit Kollisionen mit dem regulären Plan, die keine sind. Die Capability `schedule` wertet deshalb den Datumsbereich aus dem Endpunktnamen aus; die Regel und ihr Rückfall stehen dort.

**Authentifizierung:** Keine. **Eigentümer/Betreiber:** Fachbereich Informatik, FH Dortmund (siehe INT-001). **Verfügbarkeit:** Nicht dokumentiert, kein bekanntes SLA.

**Cache-Regel (Vorschlag):** Je Studiengang/Semester geräteseitig mit kurzer Ablaufzeit (Vorschlag: ein Tag) cachen. Für die Raumbelegung (siehe Nutzungshinweis unten) serverseitig periodisch abrufen und aggregieren, nicht bei jeder Anfrage neu über alle Kombinationen iterieren.

**Risiko:** Vergleichbar mit INT-001 (dieselbe FBWS-Infrastruktur, keine erkennbare Versionierung). Zusätzlich: Datenqualität der Rohfelder (`timeBegin`/`timeEnd` ohne führende Nullen, `weekday` als Kürzel) macht clientseitige Normalisierung notwendig; Fehler darin wirken sich auf Stundenplan **und** Raumsuche aus, da beide auf diesen Daten aufbauen.

**Befund 2026-11-27: nicht mehr öffentlich abrufbar.** `CourseOfStudy/{sname}/{grade}/Events` antwortet mit **301** auf `/fbws/timetable/…`, dort folgt **401**; nachgeprüft am 2026-12-03 mit `INPBPI/2` (301 auf `/fbws/timetable/INPBPI/2`, dann 401, `application/json+problem`). Der Fachbereich hat den Dienst hinter einen Authentifizierungs-Proxy mit Anmeldung über das Entra ID der Hochschule gelegt. Ein Zugang über eine Entra-Anwendungsberechtigung ist bei der Hochschul-IT angefragt; die Antwort steht aus. Die Angabe „Authentifizierung: Keine" gilt nicht mehr.

**Ersatzoption:** Keine bekannte Alternativquelle. **Status:** Seit spätestens 2026-11-27 ausgefallen, Zugang offen.

**Nutzungshinweis für die Raumsuche — überholt.** Ursprünglich angenommen: Der FBWS biete keinen eigenen Endpunkt für Raumbelegung, weshalb sich diese nur durch Zusammenführung der Termine aller Studiengang/Semester-Kombinationen über `roomId` herleiten lasse. Diese Annahme ist in zwei Schritten widerlegt worden — am 2026-08-24 durch die Entdeckung des raumbezogenen Endpunkts INT-009, und am 2026-08-25 endgültig durch dessen Wildcard-Form (`Room/*/AllEvents`), die alle Raumtermine in einem einzigen Aufruf liefert und in der Android-Alt-App produktiv im Einsatz ist. Für die Raumsuche wird dieser Endpunkt **nicht** mehr verwendet. Maßgeblich ist INT-009; siehe dort und Capability `room-finder`.

**Live-Verifikation 2026-08-26 (Rhythmus-Feld `interval`).** Abfrage aller aktuell angebotenen Studiengang/Fachsemester-Kombinationen (35 Paare, gesamter aktueller Bestand) zeigt `interval` ausnahmslos als `"weekly"` — kein einziges Vorkommen eines anderen Werts. Ob das Feld überhaupt einen anderen Wert kennt (z. B. für zweiwöchentliche Veranstaltungen) oder im aktuellen Semester schlicht keine solche Veranstaltung angeboten wird, bleibt offen. Die als Beispiel genannte Veranstaltung „Lern- und Arbeitstechniken" (`INPBPI`/`INPBTI`/`INPBDS`, Fachsemester 2, `courseId` `411031`) erwies sich als **wöchentlich**, kein Beleg für den Zweiwochen-Fall: ein rund dreieinviertelstündiger Block (16:00–19:20 Uhr, vier Viertelstunden-Zeitfenster), parallel in zwei Räumen (`A.2.03`, `lecturerId LUA` und `A.3.03`, `lecturerId LUA2`) angeboten, beide mit identischem `studentSet` (`A-P`).

**Befund: Parallelangebote ohne Gruppenunterscheidung im `studentSet` — aufgelöst 2026-09-04.** Die beiden Raum-Varianten tragen identische Zeit- und `studentSet`-Werte; aus den Rohdaten allein ist nicht erkennbar, welcher Raum für eine einzelne Studierende vorgesehen ist. Der Curricula-Bestand des Fachbereichs (`resources/Curricula.pdf`, Stand 24.07.2026) erklärt das: Modulnummer `411031` heißt dort „Lern- u. Arbeitstechniken/Studium Generale/Mentoring" und bündelt drei verschiedene Angebote unter einer Nummer. Die zwei Räume sind also zwei Angebote, kein Datenfehler. Die Konsequenz für den Stundenplan steht in Capability `schedule`.

**Nutzungshinweis für den Wahlpflicht-Planungsmodus (SCHED) — Live-Verifikation 2026-08-26.** Für die Wahlpflicht-Planung ruft die App diesen Endpunkt mit `{sname}=WFPB`, `{grade}=*` ab. `WFPB` ist eine eigene, in `CourseOfStudy` geführte Pseudo-Studiengangskennung („Bachelor Wahlpflichtfächer WPF") — kein regulärer Studiengang, sondern eine vom Fachbereich gepflegte Sammelkategorie, die alle aktuell angebotenen Wahlpflichtmodule direkt bündelt (Live-Abfrage 2026-08-26: 27 distinkte Module; Nachprüfung 2026-09-04: 161 Termineinträge auf rund 20 distinkte Module — die Zahl schwankt mit dem Angebot des Semesters. Beispiele: „Data Mining in Industrie und Wirtschaft", „Moderne Datenbanken", „Künstliche Intelligenz"). Jeder Eintrag trägt im Feld `name` die zulässigen Studiengänge/Vertiefungsrichtungen als `[StgPO: ...]`-Angabe, unstrukturiert im Text, nicht als eigenes Feld. Die meisten, aber nicht alle Einträge tragen zusätzlich `examinationReg` mit dem Suffix ` WP`; das Muster ist uneinheitlich genug, um nicht als alleiniges Erkennungsmerkmal zu dienen — maßgeblich ist die Zugehörigkeit zu `WFPB`, nicht der Inhalt von `examinationReg`. Ein Abruf über ein abweichendes `{grade}` des eigenen Studiengangs ist nicht mehr nötig, da `WFPB` bereits die vollständige, aktuelle Liste liefert. **Unverifiziert bleibt, ob `WFPB` auch Master-Wahlpflichtfächer abdeckt** — laut Namensgebung ausdrücklich nur Bachelor; keine äquivalente Kategorie für `INPM`/`MIPM`/`WIPM` in der Studiengangsliste gefunden.

Quelle: `alte apps/fb4_app-main/fb4_app-main/lib/areas/schedule/repositories/schedule_repository.dart`, Modell `alte apps/fb4_app-main/fb4_app-main/lib/areas/schedule/models/schedule_item.dart`

**Bezug seit 2026-12-22 (ADR 0022).** Die oben beschriebene Schnittstelle gibt es nicht mehr. Der Nachfolger ist nur im Netz der Hochschule erreichbar; ihn ruft allein der Abrufdienst ab und liefert den Bestand an das eigene Backend (`PUT /annahme/…`, `api-contract.yaml`). Weder App noch Backend sprechen den FBWS selbst an.

#### Scenario: Termine für Studiengang/Semester geladen
- **WHEN** der Abrufdienst `{sname}/{grade}/Events` mit `studentSet=*` abruft
- **THEN** liefert das System alle 26 dokumentierten Felder je Termin, `timeBegin`/`timeEnd` mit führenden Nullen normalisiert

#### Scenario: Wahlpflichtangebot über WFPB
- **WHEN** `{sname}=WFPB` und `{grade}=*` abgerufen wird
- **THEN** liefert das System die vollständige aktuelle Liste der Bachelor-Wahlpflichtmodule, ohne zusätzlichen Abruf über andere Fachsemester

#### Scenario: Alle Fachsemester eines Endpunkts in einem Abruf
- **WHEN** der Abrufdienst `{sname}/*/Events` für einen Bachelor-Endpunkt abruft
- **THEN** liefert das System die Termine sämtlicher Fachsemester dieses Endpunkts, jeder Termin mit seinem eigenen `grade`-Wert

#### Scenario: Endpunkt ohne Fachsemesterstaffelung
- **WHEN** der Abrufdienst einen Endpunkt abruft, dessen INT-001-`grades` nur `*` enthält
- **THEN** tragen sämtliche gelieferten Termine `grade: 0`, und die App gliedert sie nicht nach Fachsemester

### Requirement: INT-009 — FBWS Raumplan

Das System muss die Raumtermine des Fachbereichs über die Ressourcen `Room/`, `Room/{roomId}/Events` und `Room/{roomId}/AllEvents` beziehen. `AllEvents` nimmt mit den Abfrageparametern **`From` und `To`** (groß geschrieben, Unix-Sekunden) einen beliebigen Zeitraum entgegen und liefert die Einzeltermine darin; ohne diese Parameter antwortet der Endpunkt mit einem Standardfenster von sieben Tagen ab dem Folgetag. Der Bestand ist zugleich die Quelle für die Prüfungstermine: Einträge mit dem Namensmuster `Prüfung <Modulnummer> <Bezeichnung>` sind Prüfungen; bei ihnen sind `courseId` und `courseOfStudy` leer, die Modulnummer steht ausschließlich im Namensfeld. Herkunft: Alt: alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/retrofit/TimetableApi.java; Endpunktverhalten Recherche: FBWS live abgefragt im INT-009-Spike, 2026-09-07; Hinweis auf Einzelabsage-Korrekturen Recherche: Rücksprache FSR FB4, 2026-09-07, im selben Spike auf Instanzebene nachvollzogen.

**Aufruf**
```
GET .../timetable/current/rest/Room/?Accept=application/json
GET .../timetable/current/rest/Room/{roomId}/Events?Accept=application/json
GET .../timetable/current/rest/Room/{roomId}/AllEvents?Accept=application/json&From={unix}&To={unix}
GET .../timetable/current/rest/Room/*/AllEvents?Accept=application/json&From={unix}&To={unix}
```
Host `https://ws.inf.fh-dortmund.de`. `{roomId}` ist die Raumkennung im Format des Feldes `roomId` aus INT-002 (z. B. `A.E.01`). `Accept` ist bei diesem Dienst auch als Abfrageparameter belegt, nicht nur als Kopfzeile.

**`From`/`To` sind nirgends dokumentiert (Befund 2026-09-07).** Sie stammen aus der HTML-Repräsentation desselben Endpunkts: `…/AllEvents?Accept=text/html` liefert eine FullCalendar-Seite, deren Skript beim Blättern zwischen Wochen `From` und `To` als Unix-Sekunden setzt. **Der Dienst ignoriert unbekannte Abfrageparameter stillschweigend** und antwortet mit dem Standardfenster, statt einen Fehler zu melden — `from`/`to` in Kleinschreibung, `start`/`end`, `days`, `date`, `weeks`, `limit` und zusätzliche Pfadsegmente bleiben allesamt wirkungslos. Wer das Fenster mit einer geratenen Schreibweise zu erweitern versucht, erhält eine gültige Antwort und schließt daraus fälschlich, der Bestand reiche nur sieben Tage. Mit `From`/`To` reicht er nachweislich von Februar 2024 bis mindestens September 2027; ein einzelner Aufruf über das Jahr 2026 lieferte 9 911 Sätze.

`From`/`To` wirkt **ausschließlich auf `AllEvents`**. `Room/{roomId}/Events` und `Room/*/Events` liefern mit und ohne diese Parameter dieselbe Antwort.

**`Room/` — die Raumliste.** Liefert eine JSON-Liste von Raumkennungen; am 2026-09-07 waren es 35. Sie enthält neben den Räumen der Standorte A, B und C auch `Online`, die Außenstandorte (`EF38, 1.22`, `EF40A, E24`, `EF44, 113` und weitere) sowie den Pseudoraum `*`. Jeder Raum, den INT-002 nennt, kommt darin vor. Sie ist nicht mit der kuratierten Raumliste der Raumsuche zu verwechseln, die eigene Stammdaten sind.

**Der Stern bedeutet je Ressource etwas anderes.** In `AllEvents` ist er ein **Platzhalter** über alle Räume. In `Events` ist er eine **echte Raumkennung** — der Pseudoraum für Termine ohne Raumzuordnung. `Room/*/Events` lieferte 502 Sätze, sämtlich mit `roomId: "*"`, und keinen einzigen Termin eines echten Raums; die 13 Sätze aus `Room/A.E.01/Events` fehlen darin.

**Der Pseudoraum trägt einen erheblichen Teil der Belegung (Befund 2026-09-07).** Von 7 580 Kursinstanzen der Vorlesungszeit SoSe 2026 stehen **4 473 (59 %)** unter `roomId: "*"`; bei 4 095 davon nennt das Namensfeld den tatsächlichen Raum als Freitext, etwa `… (in Raum C.E.44)` oder `… (von 09:00-16:30 Uhr, in den Räumen C.3.34 und C.3.32)`. Wird der Raum zusätzlich aus dem Namensfeld gelesen, steigt die erfasste Belegung um **30 %**. Eine Auswertung allein über `roomId` meldet belegte Räume als frei.

**Zwei Sichten auf denselben Bestand.** `Events` liefert die **Serien** des Semesters, `AllEvents` die daraus ausmultiplizierten **Einzeltermine** samt der Einzelbuchungen:

| Feld | `Events` (Serie) | `AllEvents` (Einzeltermin) |
|---|---|---|
| `id` | leer | gesetzt, Zahl |
| `eventType` | `Course` | `Course` oder `Event` |
| `dateBegin` / `dateEnd` | Semesterspanne | beide der Termintag |
| `interval` | Zeichenkette `"weekly"` | Zahl (`0`, `1`, `2`, `3` beobachtet) |
| `termId` | Semesterkennung, z. B. `SS 26` | leer |
| `courseId`, `studentSet`, `courseOfStudy` | gesetzt | bei Kursinstanzen gesetzt, bei Einzelbuchungen leer |

Die übrigen Felder (`name`, `roomId`, `weekday`, `timeBegin`/`timeEnd` im Format `Hmm`/`HHmm` ohne führende Null, `timestampBegin`/`timestampEnd`, `lecturerName`, `lecturerSurname`, `note`, `examinationReg`, `grade`, `description`, `flags`, `created`, `modified`, `timeSlotBegin`, `timeSlotDuration`, `timeSlotColum`) entsprechen INT-002; die dortige Auffüllregel für Uhrzeiten gilt unverändert. `modified` ist eine Unix-Sekundenangabe und erlaubt es, geänderte Sätze zu erkennen. `created` trägt kleine Zahlen (`19`, `15` beobachtet) und ist keine Zeitangabe.

**Kalendarisch feststehende Ausfälle bildet der Bestand nicht ab, kurzfristige Einzelabsagen entfernt er ersatzlos (Befund 2026-09-07, Einzelabsagen nach Rückmeldung FSR FB4 nachvollzogen).** Für einen Feiertag ist der Instanzbestand eine mechanische Ausmultiplikation der Serien: Pfingstmontag (2026-05-25) trägt 167 Kursinstanzen, exakt so viele wie der Montag darauf; Fronleichnam (2026-06-04) trägt 174, exakt so viele wie der Donnerstag darauf. Über die gesamte Vorlesungszeit bleibt die Zahl der Instanzen je Wochentag ansonsten konstant — mit drei Ausnahmen, die sich auf Instanzebene vollständig aufklären lassen: Am 24.06., 06.07. und 14.07.2026 fehlen gegenüber sonst gleichen Wochentagen zusammen sechs einzelne Sitzungen, jede ersatzlos entfernt und ohne jede Markierung in `note` oder `description`. Ein Raumwechsel derselben Sitzung über die Zeit ließ sich im geprüften Semester dagegen nicht nachweisen — die einzigen gefundenen Mehrraum-Serien waren gleichzeitige Parallelbelegungen zweier Räume, keine Verlegungen. Wer aus diesem Bestand einen kalendarisch bekannten Ausfall lesen will, erhält keine Auskunft; eine kurzfristige Einzelabsage zeigt sich als stilles Verschwinden der Instanz.

**Als Prüfungsquelle rechtzeitig, aber unvollständig (Befund 2026-09-07).** Für den Prüfungszeitraum SoSe 2026 führt der Raumplan 149 Prüfungseinträge. Ihr Vorlauf — Termin minus `modified`, also eine Untergrenze — beträgt im Median 55 Tage; 87 % der Einträge haben mindestens 42 Tage Vorlauf. Das deckt den Bedarf, dessen Anmeldefrist rund sieben Wochen vor der ersten Prüfung endet. **Der Bestand ist jedoch nicht vollständig:** Von 91 Modulen des Prüfungsplans SoSe 2026 (`resources/pplan(4).xlsx`) führt der Raumplan 64 — eine Abdeckung von 70 %. Bei 61 dieser 64 stimmt der Prüfungstag exakt überein. Die 27 fehlenden sind bis auf zwei Ausnahmen wirtschaftswissenschaftliche Module der Studiengänge Wirtschaftsinformatik; die Ursache ist ungeklärt.

**Das Namensmuster trägt zu 95 %.** 142 der 149 Prüfungseinträge folgen `Prüfung <Modulnummer> <Bezeichnung>`. Belegte Abweichungen: `Prüfung Softwaretechnik 2` (ohne Modulnummer) und `Prüfungen 41065 … / 43076 …` (Plural, zwei Module in einem Eintrag). Ein Eintrag, dessen Muster nicht greift, ist als Prüfung ohne Modulbezug zu führen und der Vorfall zu protokollieren (SEC-F-060).

**`description` kann Klarnamen tragen.** Beobachtet wurden Buchungsvermerke der Form `gebucht von <Vor- und Nachname>`. Das Feld ist eine interne Notiz der Raumverwaltung und darf in der App nicht angezeigt werden.

**Das Pfadsegment vor `/rest/` ist wirkungslos.** `/timetable/ss26/`, `/timetable/ws2627/`, `/timetable/next/` und `/timetable/2026/` liefern dieselbe Antwort wie `/timetable/current/`; auch `/fbws/current/rest/…` führt auf denselben Dienst. Eine Semesterwahl über den Pfad existiert nicht. In den Serien lieferte `current` am 2026-09-07 noch `SS 26` mit der Vorlesungszeit 24.05.–24.07.2026, also das beendete Semester; der Umschaltzeitpunkt bleibt unbekannt und betrifft INT-001 und INT-002 gleichermaßen. Für die Einzeltermine ist das folgenlos, da sie über `From`/`To` adressiert werden.

**Authentifizierung:** Keine. **Eigentümer/Betreiber:** Fachbereich Informatik, FH Dortmund (dieselbe FBWS-Infrastruktur wie INT-001/INT-002, eigener Pfad `/timetable/` statt `/fbws/`). **Verfügbarkeit:** Nicht dokumentiert, kein bekanntes SLA.

**Cache-Regel (Vorschlag):** Kurze Ablaufzeit wie bei INT-002 (Vorschlag: ein Tag), da Terminänderungen kurzfristig möglich sind. Der Zeitraum ist beim Abruf ausdrücklich zu setzen, statt sich auf das Standardfenster zu verlassen.

**Risiko:** Wie INT-001/INT-002 (dieselbe Infrastruktur, keine erkennbare Versionierung). Hinzu kommt, dass `From`/`To` undokumentiert sind und der Dienst unbekannte Parameter stillschweigend ignoriert — eine Umbenennung würde nicht als Fehler auffallen, sondern stillschweigend auf das Sieben-Tage-Fenster zurückfallen. Ein Abruf muss deshalb prüfen, ob der gelieferte Zeitraum dem angeforderten entspricht (SEC-F-060).

**Ersatzoption:** Für die Serien die Vereinigung über INT-001 + INT-002, über `roomId` zusammengeführt — nachweislich gleichwertig (Differenz 0,2 %). Für die Einzeltermine gibt es keine Ersatzoption.

**Befund 2026-11-27: nicht mehr öffentlich abrufbar.** `Room/*/AllEvents` antwortete mit **301** auf `/fbws/timetable/…`, dort mit **401**. Am 2026-12-03 abweichend beobachtet: `Room/`, `Room/{roomId}/Events` und `Room/*/AllEvents` (auch mit `From`/`To`) antworten mit **301** auf `https://www.fh-dortmund.de/`, dort **200** mit HTML. Der Statuscode allein zeigt den Ausfall damit nicht; ein Abruf muss eine Antwort, die keine JSON-Liste ist, als Fehler werten. Der Fachbereich hat den Dienst hinter einen Authentifizierungs-Proxy mit Anmeldung über das Entra ID der Hochschule gelegt. Ein Zugang über eine Entra-Anwendungsberechtigung ist bei der Hochschul-IT angefragt; die Antwort steht aus. Die Angabe „Authentifizierung: Keine" gilt nicht mehr.

**Status:** Seit spätestens 2026-11-27 ausgefallen, Zugang offen. Davor bestätigt und produktiv erprobt, Verhalten am 2026-09-07 im Spike vermessen.

**Bezug seit 2026-12-22 (ADR 0022).** Die oben beschriebene Schnittstelle gibt es nicht mehr. Der Nachfolger ist nur im Netz der Hochschule erreichbar; ihn ruft allein der Abrufdienst ab und liefert den Bestand an das eigene Backend (`PUT /annahme/…`, `api-contract.yaml`). Weder App noch Backend sprechen den FBWS selbst an.

#### Scenario: Alle Raumtermine in einem Aufruf
- **WHEN** der Platzhalter-Aufruf `Room/*/AllEvents` mit `From` und `To` genutzt wird
- **THEN** liefert das System alle Raumtermine des angeforderten Zeitraums in einer Antwort, ohne Iteration über Studiengang/Semester-Kombinationen

#### Scenario: Zeitraum ausdrücklich anfordern
- **WHEN** Raumtermine für einen bestimmten Zeitraum benötigt werden
- **THEN** wird `Room/*/AllEvents` mit `From` und `To` als Unix-Sekunden aufgerufen, und die Antwort wird darauf geprüft, ob sie den angeforderten Zeitraum abdeckt

#### Scenario: Aufruf ohne Zeitraum
- **WHEN** `AllEvents` ohne `From` und `To` aufgerufen wird
- **THEN** liefert das System nur die sieben Tage ab dem Folgetag, was für jede Auswertung mit Vorlauf zu wenig ist

#### Scenario: Stern in Room/*/Events ist keine Wildcard
- **WHEN** `Room/*/Events` aufgerufen wird
- **THEN** liefert das System ausschließlich Termine des Pseudoraums `*` ohne Raumzuordnung und keinen Termin eines echten Raums

#### Scenario: Raum steht im Namensfeld
- **WHEN** ein Termin `roomId: "*"` trägt und sein Name eine Raumangabe als Freitext enthält
- **THEN** ist der Raum aus dem Namensfeld zu lesen, weil die Belegung sonst um rund ein Drittel zu niedrig ausfällt

#### Scenario: Kalendarisch feststehender Ausfall nicht ableitbar
- **WHEN** geprüft wird, ob ein Feiertag oder eine sonst kalendarisch bekannte Unterbrechung im Raumplan als Ausfall erkennbar ist
- **THEN** gibt der Raumplan darüber keine Auskunft — er führt auch gesetzliche Feiertage als belegt

#### Scenario: Kurzfristige Einzelabsage erkennbar
- **WHEN** eine einzelne Sitzung einer sonst regelmäßigen Serie krankheits- oder ausfallbedingt abgesagt wird
- **THEN** fehlt die betroffene Instanz im nächsten Abruf, ohne Markierung des Grundes in `note` oder `description`

#### Scenario: Prüfungseintrag erkennen
- **WHEN** ein Datensatz dem Namensmuster `Prüfung <Modulnummer> <Bezeichnung>` folgt
- **THEN** gilt er als Prüfungstermin, und die Modulnummer ist dem Namensfeld zu entnehmen, nicht dem leeren Feld `courseId`

#### Scenario: Buchungsvermerk nicht anzeigen
- **WHEN** ein Termin im Feld `description` einen Buchungsvermerk mit Klarnamen trägt
- **THEN** wird dieses Feld nicht an die App ausgeliefert und nicht angezeigt

## REMOVED Requirements

### Requirement: INT-019 — FBWS Gruppenkennung zur Matrikelnummer

**Reason**: Von außerhalb der Hochschule nicht mehr erreichbar; über das eigene Backend würden Matrikelnummern verarbeitet (ADR 0022).

**Migration**: Eingabe der Gruppenkennung von Hand (Capability `schedule`).
