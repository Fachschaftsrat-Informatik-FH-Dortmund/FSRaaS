## Purpose

Dieses Register ist die einzige Stelle im Anforderungsbestand, an der externe Systeme im Detail beschrieben werden: Aufruf, Antwortstruktur, Authentifizierung, Betrieb, Risiko und Ersatzoptionen. Jede Feature-Capability, die eine externe Schnittstelle nutzt, verweist auf die betreffende `INT-###`-Nummer (historische Kennung, bleibt als Referenzanker erhalten) statt Endpunktdetails zu duplizieren. Vormals `specs/platform/integrations.md` (Präfix `INT`), migriert nach ADR 0019. Owner: FSR FB4.

**Regel: Endpunktdetails stehen nur hier.** Eine Feature-Capability darf eine Schnittstelle benennen und ihre fachliche Nutzung beschreiben, aber keine URL, keinen Feldnamen und keine Antwortstruktur duplizieren. Ändert sich ein Endpunkt, wird ausschließlich dieses Register angepasst; die Feature-Capabilities bleiben unverändert gültig, solange sich die fachliche Nutzung nicht ändert.

Jeder Eintrag ist als eigenes Requirement geführt (kein EARS-Einzelsatz, da er eine Schnittstelle als Ganzes beschreibt, siehe `specs/README.md` Abschnitt 4, Sonderfall INT) und trägt weiterhin seine historische `INT-###`-Nummer als Referenzanker, weil neun Feature-Capabilities und mehrere ADRs darauf verweisen.

## Requirements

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

### Requirement: INT-003 — News-Feed

Das System muss die vom FSR veröffentlichten News-Meldungen laden und dabei zwingend mit 24-Stunden-Zeitformat (`HH`) parsen. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/news/repositories/news_repository.dart.

**Aufruf**
```
GET https://fb4app.hemacode.de/getNews.php
```
Keine Parameter.

**Antwortstruktur**
Die Antwort ist eine JSON-Liste, UTF-8-kodiert (die Kodierung muss explizit als UTF-8 dekodiert werden, nicht der Standard-Zeichensatz der HTTP-Bibliothek).

| Feld | Typ | Bedeutung |
|---|---|---|
| `header` | String | Titel der Meldung |
| `date` | String, Format `dd.MM.yyyy - HH:mm:ss` | Veröffentlichungszeitpunkt |
| `body` | String | Meldungstext |
| `list` | String | Verteiler/Quelle der Meldung |

**Bekannter Fehler der Alt-App:** Sie parst `date` mit dem Muster `dd.MM.yyyy - hh:mm:ss`, also mit der 12-Stunden-Stunde `hh` statt der 24-Stunden-Stunde `HH` (`alte apps/fb4_app-main/fb4_app-main/lib/areas/news/models/news_item.dart:26`). Da im Datenformat keine AM/PM-Angabe mitgeliefert wird, werden Zeiten ab 13:00 Uhr dadurch falsch interpretiert. **Die Neuentwicklung muss 24-Stunden-Parsing (`HH`) verwenden.**

**Authentifizierung:** Keine. **Eigentümer/Betreiber:** Private Infrastruktur unter der Domain `hemacode.de`. Trägerschaft und Fortbestand sind aus dem Code nicht ersichtlich und ungeklärt. **Verfügbarkeit:** Kein bekannter Vertrag, keine zugesagte Verfügbarkeit.

**Cache-Regel (Vorschlag):** Kurzfristig geräteseitig cachen (Vorschlag: 15 Minuten), damit Ausfälle des Diensts kurzzeitig überbrückt werden, ohne veraltete Meldungen lange anzuzeigen.

**Risiko:** **Hoch.** Private Infrastruktur ohne bekannten Betreibervertrag; Ausfall oder Abschaltung ist jederzeit möglich, ohne dass FSR oder FH Dortmund darauf Einfluss hätten.

**Befund zur Zertifikatsprüfung.** Über dem Abruf steht in `news_repository.dart:7` der Kommentar, die HTTPS-Vertrauensprüfung müsse umgangen werden, weil die FH Dortmund keine gültigen Zertifikate verwende. Eine solche Umgehung ist im Code jedoch **nicht vorhanden**: Es gibt weder `HttpOverrides`, noch einen `badCertificateCallback`, noch `NSAllowsArbitraryLoads` in der iOS-Konfiguration oder eine Freigabe für unverschlüsselten Verkehr unter Android. Der Aufruf erfolgt als gewöhnliches `https`-Get mit regulärer Zertifikatsprüfung. Der Kommentar ist damit ein Überbleibsel und beschreibt nicht das tatsächliche Verhalten. Festzuhalten für die Neuentwicklung: Die Zertifikatsprüfung wird unter keinen Umständen abgeschaltet. Trifft man auf ein ungültiges Zertifikat eines Hochschulsystems, ist das beim Betreiber zu klären und nicht clientseitig zu umgehen. Der Kommentar darf nicht als Vorbild oder Rechtfertigung dienen.

**Ersatzoption:** Eigener Abruf der Ursprungsquelle über das eigene Backend (INT-008), das die News-Redaktion des FSR direkt bedient, statt über die private Vermittler-Infrastruktur zu laufen.

**Status:** Aktiv, aber mit hohem Ablöserisiko; siehe `specs/decisions/0007-datenquellen-mensa-und-news.md`.

Quelle: `alte apps/fb4_app-main/fb4_app-main/lib/areas/news/repositories/news_repository.dart`, Modell `alte apps/fb4_app-main/fb4_app-main/lib/areas/news/models/news_item.dart`

#### Scenario: Meldung mit Nachmittagszeit
- **WHEN** eine Meldung mit `date` `"24.08.2026 - 14:30:00"` geladen wird
- **THEN** wertet das System sie als 14:30 Uhr aus, nicht als vormittags fehlinterpretiert

### Requirement: INT-004 — Mensa-Speisepläne (abgelöst durch INT-015)

Dieser Eintrag beschreibt den von der Flutter-Alt-App genutzten Weg und wird von der Neuentwicklung **nicht** verwendet; er bleibt zur Nachvollziehbarkeit der Ablöseentscheidung stehen. Herkunft: Alt: bewusst verworfen.

**Aufruf**
```
GET http://fb4app.hemacode.de/getMeals.php?location={city}&mensa={id}&date=YYYY-MM-DD
```
`{city}` ist `tu-dortmund` oder `fh-dortmund`, `{id}` die Mensa-Kennung.

**Antwortstruktur**
Die Antwort ist ein JSON-Objekt mit Feld `meals`, UTF-8-kodiert (wie bei INT-003 explizit zu dekodieren).

| Feld | Typ | Bedeutung |
|---|---|---|
| `meals` | Liste von Objekten | Gerichte des Tages |
| `meals[].type` | String | Kategorie, z. B. `Menü 1`, `Tagesgericht`, `Vegetarisches Menü`, `Beilagen` |
| `meals[].title` | String | Bezeichnung des Gerichts |
| `meals[].priceStudent` | Zahl | Preis für Studierende |
| `meals[].priceEmployee` | Zahl | Preis für Mitarbeitende |
| `meals[].priceGuests` | Zahl | Preis für Gäste |
| `meals[].supplies` | Liste von Strings | Zusatzstoff-/Allergenhinweise |

**Authentifizierung:** Keine. **Eigentümer/Betreiber:** Dieselbe private Infrastruktur wie INT-003 (`hemacode.de`). Fungiert als Vermittler auf OpenMensa, ist selbst keine Primärquelle. **Verfügbarkeit:** Kein bekannter Vertrag, keine zugesagte Verfügbarkeit.

**Risiko:** **Hoch, aus zwei Gründen:** erstens dieselbe private, vertragslose Infrastruktur wie INT-003; zweitens erfolgt der Aufruf **unverschlüsselt über `http://`**. Zugangsdaten werden hier zwar nicht übertragen, wohl aber die vollständige Anfrage samt Standort- und Mensa-Wahl, einsehbar für jeden Netzwerkteilnehmer auf dem Übertragungsweg.

**Ersatzoption:** **INT-015** (Mensa-API des ITMC der TU Dortmund). Die Android-Alt-App nutzt bereits eine offizielle, TLS-gesicherte und deutlich reichhaltigere Quelle.

**Status:** **Abgelöst durch INT-015** (entschieden 2026-08-25). INT-015 liefert dieselben Inhalte über HTTPS, ohne private Vermittler-Infrastruktur, zusätzlich mit Öffnungszeiten und zweisprachigen Bezeichnungen — womit alle drei in `specs/decisions/0007-datenquellen-mensa-und-news.md` genannten Probleme (unklare Trägerschaft, fehlendes TLS, Vermittler statt Primärquelle) auf einmal entfallen.

Quelle: `alte apps/fb4_app-main/fb4_app-main/lib/areas/canteen/repositories/meals_repository.dart`, Modell `alte apps/fb4_app-main/fb4_app-main/lib/areas/canteen/models/meal.dart`

#### Scenario: Nicht mehr genutzt
- **WHEN** die Neuentwicklung Mensa-Speisepläne lädt
- **THEN** verwendet sie INT-015, nicht diesen Endpunkt

### Requirement: INT-005 — Push-Benachrichtigungen

Das System muss Nutzerinnen und Nutzer über neue News-Meldungen benachrichtigen können, sofern aktiviert, mit plattformabhängigem Zustellweg. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/utils/plugins/push_notification_manager.dart.

**Aufruf**
Nach Plattform unterschieden (entschieden 2026-08-25, `specs/decisions/0008-vertrieb-ueber-drei-app-stores.md`):

| Plattform | Zustellweg | Registrierung/Abmeldung |
|---|---|---|
| Android | UnifiedPush: Registrierung bei einem auf dem Gerät installierten Distributor — einem FCM-basierten Distributor auf Geräten mit Google Play Services, einem quelloffenen Distributor (z. B. ntfy) auf reinen F-Droid-/GrapheneOS-Geräten | App registriert bei Aktivierung einen UnifiedPush-Endpunkt beim Backend, meldet ihn bei Deaktivierung wieder ab |
| iOS | Firebase Cloud Messaging (FCM) als Bridge zu Apples APNs, unverändert gegenüber dem ursprünglichen Plan | `subscribeToTopic("Aktuelles")` bei Aktivierung, `unsubscribeFromTopic("Aktuelles")` bei Deaktivierung |

Grund für die Unterscheidung: F-Droid existiert ausschließlich für Android und schließt proprietäre Abhängigkeiten wie FCM im Build aus; iOS ist von F-Droid nicht betroffen, und Apple lässt für Hintergrund-Push ohnehin ausschließlich APNs zu, zu dem FCM auf iOS technisch nur als Bridge dient. Auslösend ist in beiden Fällen ausschließlich eine Einstellung in der App (Opt-in); es gibt kein serverseitig erzwungenes Abonnement.

**Antwortstruktur**
Nicht abschließend bekannt: Die Alt-App verarbeitet eingehende Nachrichten nicht (der zugehörige Handler ist im Quellcode auskommentiert). Für die Neuentwicklung ist die Nutzlaststruktur einer eingehenden Nachricht (z. B. Verweis auf die zugehörige News-Meldung für Deep-Linking) für beide Zustellwege neu zu definieren. Die Nutzlast muss darüber hinaus die Metadaten mitführen, die die App für die geräteseitige Auswertung der Positiv- und Sperrliste braucht: Klassifizierung, Quelle/Verteiler und Titel der Meldung (Capability `news`). Ohne diese Felder kann die App eine Benachrichtigung nicht regelkonform unterdrücken; sie benachrichtigt dann im Zweifel und protokolliert die Abweichung. Die Regeln selbst werden nicht übertragen und sind dem Backend nicht bekannt.

**Authentifizierung:** Android: je registriertem UnifiedPush-Endpunkt eine vom Backend vergebene Endpunkt-Kennung, keine Firebase-Projektbindung. iOS: Geräteregistrierung über Firebase (projektgebunden über `google-services.json`/Firebase-Projektkonfiguration). In beiden Fällen keine Nutzerauthentifizierung.

**Eigentümer/Betreiber:** Android: kein einzelner zentraler Betreiber mehr — abhängig vom auf dem Gerät installierten Distributor. iOS: weiterhin Google (Firebase Cloud Messaging) als Bridge zu Apple (APNs).

**Verfügbarkeit:** Android: abhängig vom gewählten Distributor, nicht projektspezifisch geprüft. iOS: Google-SLA für Firebase sowie Apples APNs-Verfügbarkeit, nicht projektspezifisch geprüft.

**Risiko:** iOS bleibt wie bisher von einem außerhalb der FH Dortmund betriebenen Drittanbieterdienst abhängig; Google vergibt dabei eine pseudonyme Geräte-ID zur Zustellung (siehe Capability `security-and-privacy`). Android ist durch UnifiedPush weniger einseitig von Google abhängig, setzt aber voraus, dass auf dem Gerät ein Distributor installiert ist — ohne installierten Distributor ist auf Android kein Push möglich (Rückfalloption siehe unten).

**Ersatzoption:** Keine im Alt-Code erkennbare Alternative geprüft. Bei Verzicht oder fehlendem Android-Distributor: In-App-Benachrichtigung ohne Push als Rückfalloption.

**Status:** Aktiv, Opt-in-Verhalten wird für die Neuentwicklung beibehalten; spezifiziert in Capability `settings` und Capability `news`, datenschutzrechtliche Einordnung in Capability `security-and-privacy`. Der Fan-out-Mechanismus im Backend (ein UnifiedPush-Aufruf je Android-Endpunkt statt eines einzelnen FCM-Themen-Aufrufs) ist in Capability `backend-and-api` noch nicht spezifiziert, siehe Offene Punkte in ADR 0008.

Quelle: `alte apps/fb4_app-main/fb4_app-main/lib/utils/plugins/push_notification_manager.dart`

#### Scenario: Opt-in auf Android ohne Distributor
- **WHEN** ein Android-Gerät keinen UnifiedPush-Distributor installiert hat
- **THEN** fällt das System auf In-App-Benachrichtigung ohne Push zurück

### Requirement: INT-006 — HISinOne (Notenübersicht)

**Status: offen.** Ein *offizieller* Zugangsweg für Drittanwendungen ist weiterhin unbekannt und muss in einem Spike geklärt werden, bevor Capability `grades` umgesetzt wird. Herkunft: Recherche: portal.fh-dortmund.de, 2026-08-25.

**Befund 2026-08-25 (Android-Alt-App).** HISinOne läuft unter `https://portal.fh-dortmund.de/qisserver/`. Die Android-Alt-App meldet sich dort per Formular-Login mit den Feldern `asdf`/`fdsa` an — dieselbe Mechanik, die die Flutter-Alt-App gegen ODS verwendete, nur gegen das Nachfolgesystem und mit geräteseitig verschlüsselt gespeicherten Zugangsdaten. Sie nutzt diesen Zugang allerdings **nicht** für die Notenübersicht, sondern ausschließlich für den Semesterticket-Bezug; Details dazu in INT-017. Für die Notenübersicht ändert der Befund nichts: Ein Formular-Login mit Passwort-Replay ist für die Neuentwicklung ausgeschlossen (Capability `security-and-privacy`), unabhängig davon, gegen welches System er läuft. Der Spike bleibt damit vollständig offen — er muss klären, ob das Portal einen tokenbasierten Zugang anbietet, nicht ob ein Formular-Login technisch möglich wäre.

**Zweck**
Anzeige der individuellen Prüfungsergebnisse (Notenübersicht) der Studierenden. In HISinOne noch zu klären; nachfolgend zum Vergleich das **abgelöste** ODS-Verfahren, damit erkennbar ist, was ersetzt wird.

**Zum Vergleich: das abgelöste ODS-Verfahren**

**Aufruf (Login)**
```
POST https://ods.fh-dortmund.de/ods
```
Formularfelder: `LIMod`, `HttpRequest_PathFile`, `HttpRequest_Path`, `RemoteEndPointIP` (fest verdrahtet auf `10.11.15.121`), `User`, `PWD`, `x`, `y`. Das Sitzungstoken `SIDD` wird aus dem `content`-Attribut eines Meta-Refresh-Tags der HTML-Antwort extrahiert.

**Aufruf (Notenabruf)**
```
GET https://ods.fh-dortmund.de/ods?Sicht=DSTL&SIDD={token}
```

**Antwortstruktur**
HTML-Antwort. Die Noten werden aus der ersten Tabelle mit CSS-Klasse `maintable` gelesen, spaltenweise per festem Index:

| Spaltenindex | Bedeutung |
|---|---|
| 0 | Name |
| 1 | Semester |
| 2 | ECTS |
| 3 | Status |
| 4 | Versuch |
| 5 | Prüfungsart |
| 7 | Anmerkung |
| 8 | Note |

(Spaltenindex 6 wird von der Alt-App nicht ausgewertet.)

**Authentifizierung:** Benutzername/Passwort im Login-Formular, danach sitzungsbasiert über `SIDD` als Query-Parameter. **Eigentümer/Betreiber:** FH Dortmund (Hochschulrechenzentrum/Prüfungsamt-nahes System). **Verfügbarkeit:** Nicht dokumentiert; durch HISinOne bereits abgelöst.

**Risiko:** **Sicherheitsbefund am Altverfahren:** Die Alt-App speichert Benutzername und Passwort im Klartext im Secure Storage des Geräts und sendet sie bei jedem Ablauf des Tokens erneut an den Server (`alte apps/fb4_app-main/fb4_app-main/lib/areas/ods/repositories/ods_repository.dart`). Für die Neuentwicklung ist Passwort-Replay dieser Art **ausgeschlossen**; gefordert ist eine Anbindung über SSO oder eine offizielle, dafür vorgesehene Schnittstelle von HISinOne, nicht die Nachbildung des ODS-Verfahrens.

**Ersatzoption:** HISinOne selbst ist die Ersatzoption für ODS; welcher Zugangsweg dafür genutzt wird, ist der offene Punkt dieses Eintrags.

**Status:** Offen. Spike erforderlich vor jeder Umsetzung von Capability `grades`.

Quelle (Altverfahren): `alte apps/fb4_app-main/fb4_app-main/lib/areas/ods/services/ods_authentication_service.dart`, `alte apps/fb4_app-main/fb4_app-main/lib/areas/ods/repositories/ods_repository.dart`

#### Scenario: Kein Formular-Login gegen Hochschulsysteme
- **WHEN** die Neuentwicklung Notenübersicht anbindet
- **THEN** verwendet sie SSO oder eine offizielle HISinOne-Schnittstelle, niemals ein Formular-Login mit gespeichertem Passwort

### Requirement: INT-007 — BookStack (FSR-Wiki)

**Status: Kernzugriff bestätigt, Berechtigungsmodell offen.** Das System muss FSR-Wiki-Inhalte über die BookStack-REST-API laden. Herkunft: Recherche: wiki.fsrfb4.de/api, 2026-08-26.

**Aufruf**
Bestätigt durch Live-Testabruf (2026-08-26): BookStack bietet eine REST-API unter `https://wiki.fsrfb4.de/api/`. Genutzte Endpunkte im Test: `/shelves`, `/books`, `/books/{id}`, `/pages`, `/pages/{id}`, alle liefern JSON. Antwortheader nennen ein Rate-Limit von 180 Anfragen pro Zeitfenster (`X-RateLimit-Limit`/`X-RateLimit-Remaining`).

**Antwortstruktur**
Bestätigt: Shelf › Book › Chapter › Page. Ein Buch liefert unter `contents` eine gemischte Liste aus Kapiteln und direkt zugeordneten Seiten (Feld `type`: `"page"` oder `"chapter"`); Kapitel enthalten ihrerseits `pages`. Seiteninhalt liegt im Feld `html` (bei den geprüften, mit dem WYSIWYG-Editor erstellten Seiten befüllt) bzw. `markdown` (bei den geprüften Seiten leer, da `editor: "wysiwyg"`, nicht `"markdown"`). Für die App ist `html` deshalb die verlässlichere Quelle, nicht `markdown` wie zuvor angenommen.

**Authentifizierung:** Bestätigt: Token-ID und Token-Secret im `Authorization`-Header nach dem Muster `Authorization: Token <id>:<secret>`; ohne gültigen Token antwortet die API mit `401`. Ein Token existiert (bereitgestellt vom FSR, Token-Name `fsraas-backend`, Stand 2026-08-26) — läuft vorerst testweise über ein persönliches Nutzerkonto im Wiki, nicht über ein Dienstkonto. Für den produktiven Einsatz ist ein eigenes BookStack-Konto mit auf lesenden Zugriff beschränkten Berechtigungen vorzusehen, statt dauerhaft über ein persönliches Konto zu laufen. Das Token-Secret selbst wird nicht im Anforderungsbestand geführt.

**Eigentümer/Betreiber:** FSR Informatik. Instanz erreichbar unter `https://wiki.fsrfb4.de`, TLS bestätigt. **Verfügbarkeit:** Bestätigt erreichbar (2026-08-26). Umfang zum Prüfzeitpunkt: 2 Regale, 12 Bücher, 87 Seiten.

**Cache-Regel (Vorschlag):** Wiki-Inhalte sind änderungsarm; Seiten geräteseitig mit Ablaufzeit von einem Tag cachen, mit manueller Aktualisierungsmöglichkeit.

**Risiko:** Mittel: Der API-Zugang selbst ist bestätigt, die Berechtigungsabgrenzung dagegen nicht. Der geprüfte Token liefert uneingeschränkt alle Bücher zurück, einschließlich des Buchs „Intern" (BookStack-Beschreibung: „Diese Infos sind nicht öffentlich"). Ohne ein auf freigegebene Inhalte beschränktes Konto oder eine serverseitige Positivliste würde die App interne FSR-Inhalte an Studierende ausliefern.

**Ersatzoption:** Eingebettete Webansicht (WebView) der BookStack-Instanz als Rückfalloption, falls der native Weg aus Berechtigungsgründen nicht tragfähig ist.

**Status:** Kernzugriff bestätigt (URL, Authentifizierung, Antwortstruktur, HTML-Inhalt). Offen bleibt, mit welchem Berechtigungsmodell freigegebene von internen Inhalten getrennt werden — siehe `specs/decisions/0005-wiki-bookstack-anbindung.md`.

Quelle: Live-Testabruf gegen `https://wiki.fsrfb4.de/api/` mit vom FSR bereitgestelltem Token, 2026-08-26.

#### Scenario: Interner Inhalt ohne Berechtigungsabgrenzung
- **WHEN** kein auf freigegebene Inhalte beschränktes Konto oder keine serverseitige Positivliste konfiguriert ist
- **THEN** darf die App das Buch „Intern" nicht an Studierende ausliefern — Umsetzung des Berechtigungsmodells ist Voraussetzung für den produktiven Einsatz

### Requirement: INT-008 — Eigenes Backend

**Status: Betreiber geklärt, Vertrag in `api-contract.yaml` spezifiziert.** Das System muss die Community- und Aggregationsfunktionen, für die es keine geeignete externe Schnittstelle gibt, über ein eigenes Backend tragen. Herkunft: NEU, der Mensa-Anteil am 2026-09-22 vom Zwischenspeichern auf Durchreichen umgestellt.

Aufgaben: Entgegennahme und Auslieferung der Mensa-Bewertungen (RATE). Verwaltung der Events und Helfer-Anmeldungen (EVENT, HELFER). Vermittlung der E-Key-Verknüpfungen (EKEY) an das bestehende E-Key-Verwaltungstool des FSR (INT-014) — keine eigene E-Key-Datenhaltung, siehe dort. Periodischer Abruf und Zwischenspeicherung der Raumtermine aus INT-009 (Wildcard-Form); **keine** Zusammenführung über Studiengang/Semester-Kombinationen mehr — siehe Nutzungshinweis bei INT-009. Vorgelagerter Zwischenspeicher für INT-003 und INT-010 zur Ablösung der Abhängigkeit von `hemacode.de` und zur Entkopplung der App von HTML-Auswertungen. Für die Mensa-Daten aus INT-020 **kein** Zwischenspeicher, sondern Durchreichen je Anfrage (siehe INT-020 und Capability `backend-and-api`). Pflege und Auslieferung der Stammdaten, die keine externe Quelle hat: Mensa-Liste, Raumliste, Links- und Downloads-Liste, Semestertermine, Ticket-Bildzuschnitt.

**Aufruf**
`openspec/specs/api-contract.yaml` — versionierte OpenAPI-Beschreibung, Quelle der Wahrheit für jeden Aufruf zwischen App beziehungsweise Admin-Oberfläche und Backend (`specs/decisions/0011-monorepo-und-openapi-vertrag.md`). Aufgabenschnitt und Prinzipien: Capability `backend-and-api`.

**Antwortstruktur**
Siehe `openspec/specs/api-contract.yaml`.

**Vorgänger: `app.fsrfb4.de` (abzulösen)**
Der FSR betreibt bereits ein Backend unter `https://app.fsrfb4.de`, das die Android-Alt-App bedient. Es ist am 2026-08-25 erreichbar und liefert drei von der App genutzte Ressourcen. **Ergänzung 2026-08-26:** Der Quellcode dieses Backends (`alte apps/app.fsrfb4.de/`) liegt inzwischen ebenfalls vor — ein schlankes PHP-System ohne Framework, MySQL als Datenhaltung. Er bestätigt und verfeinert den zuvor nur live erprobten Befund:

| Aufruf | Zweck |
|---|---|
| `GET /data`, `POST /data` (Feld `Key`) | Ferngepflegte Stammdaten als Liste von Schlüssel-Wert-Paaren |
| `POST /messages/messages.php` (Felder `Sprache`, `API`, `VersionCode`) | Serverseitige Hinweise an die App, abhängig von Sprache und App-Version |
| `GET /studiengaenge.json` | Rückfallliste der Studiengänge, falls INT-001 nicht erreichbar ist |

Beobachtete Schlüssel unter `/data`: `semester_beginning`, `semester_end`, `ws_start`, `ss_start`, `examplan`, `timeplan`, `ticket_rect_coordinates`, `canteens`, `rooms`, `links`, `file_downloads`, `news_url`.

**Lese-/Schreibtrennung bei `/data` (Quellcode-Befund).** `data/index.php` (Lesepfad, von der App aufgerufen) und `data/admin/data.php` (Schreibpfad) sind zwei getrennte Skripte gegen dieselbe MySQL-Tabelle `app_data` (Spalten `datakey`/`Value`, `INSERT … ON DUPLICATE KEY UPDATE`). Der Schreibpfad liegt hinter HTTP-Basic-Auth (`.htaccess`/`.htpasswd`) und wird über ein einfaches HTML-Formular bedient, das je Aufruf genau ein Schlüssel-Wert-Paar setzt — keine Übersicht, keine Validierung, keine Historie. Das ist die technische Ursache des veralteten Bestands (siehe unten) und stützt konkret, warum Capability `admin` eine echte Pflegeoberfläche statt eines Formulars vorsieht.

**Feinstruktur von `/messages/messages.php` (Quellcode-Befund).** Ein Hinweis ist reichhaltiger als ein einzelner Datensatz: `ID`, zweisprachiger `Titel`/`Text` (Spaltenpaare `_de`/`_en`), bis zu zwei Buttons mit je eigenem zweisprachigem Text und einer serverseitig hinterlegten Aktion (`Button1Action`/`Button2Action` — Bedeutung aus dem PHP-Code allein nicht ableitbar, vermutlich ein clientseitig interpretierter Aktionscode), eine `Dauerhaft`-Kennzeichnung sowie Gültigkeit über Bereiche von Android-API-Level (`Min_API`/`Max_API`) und `VersionCode` (`Min_VersionCode`/`Max_VersionCode`), gefiltert auf `Aktiv = TRUE`. Das ist eine gezielte Handlungsaufforderung, kein Nachrichtentext — relevant für die offene Frage in `specs/open-questions.md`, ob dieser Mechanismus eigenständig fortgeführt oder in NEWS aufgelöst wird.

**Verwaiste Endpunkte (Quellcode-Befund, nicht zuvor bekannt).** `feedback/feedback.php` nimmt POST-Daten (`Name`, `Feedback`, `Api`, `VersionCode`) entgegen und legt sie in der Tabelle `app_feedback` ab, die serverseitig zusätzlich `Nr` (fortlaufend, Primärschlüssel) und `Zeit` (Zeitstempel) führt. Zwei weitere, per HTTP-Basic-Auth geschützte Skripte lesen diesen Bestand lesend aus: `feedback/admin/api.php` (JSON, alle Spalten) und `feedback/admin/index.php` (dieselben Daten als HTML-Tabelle, ohne Lösch- oder Bearbeitungsfunktion — reine Anzeige). Beide Alt-Apps rufen `feedback.php` jedoch **nicht** auf — Android wie Flutter öffnen für „Feedback" stattdessen den Mail-Client (`specs/product/legacy-inventory.md`, AND-036/L-074). Der gesamte Feedback-Pfad ist damit ohne Client und braucht in der Neuentwicklung keine Entsprechung.

**Vollständigkeitsprüfung 2026-08-26.** Der abgelegte Codestand von `app.fsrfb4.de` enthält, außerhalb der vendorierten Drittbibliothek `*/admin/passwd/` (Login-Oberfläche der Admin-Bereiche, Fremdcode), genau sechs PHP-Dateien — alle oben genannt, keine weiteren. Die `.htaccess`-Dateien beider Admin-Verzeichnisse erzwingen HTTPS und HTTP-Basic-Auth, enthalten aber keine Rewrite-Regeln auf weitere, hier nicht erfasste Routen.

**Der Datenbestand ist veraltet:** Die live abgefragte Antwort vom 2026-08-25 liefert `semester_beginning: 25.09.2023` und `semester_end: 19.01.2024` — Werte aus dem Wintersemester 2023/24. Der Dienst läuft, wird aber nicht mehr gepflegt.

Entschieden 2026-08-25: Das fachliche Konzept der ferngepflegten Stammdaten wird übernommen, die technische Umsetzung neu gebaut. Die Pflege wandert in die Admin-Oberfläche (Capability `admin`), die Auslieferung in den OpenAPI-Vertrag. `app.fsrfb4.de` wird nach der Umstellung abgeschaltet; die dort verlinkte private Domain `hoolycraap.de` entfällt damit ebenfalls.

Der Rückfallmechanismus `studiengaenge.json` ist übernehmenswert: Er macht die Studiengangsauswahl unabhängig von der Erreichbarkeit des Hochschulsystems und gehört als Muster in den Zwischenspeicher-Anteil des neuen Backends. Anmerkung 2026-08-26: Im abgelegten Quellcode-Stand von `app.fsrfb4.de` ist keine `studiengaenge.json` als statische Datei auffindbar — möglicherweise, weil die vorliegende Ablage nicht jede statische Asset-Datei enthält. Live-Erreichbarkeit war am 2026-08-25 nicht Gegenstand der Prüfung; vor Umsetzung kurz zu bestätigen, dass der Rückfallbestand tatsächlich noch existiert.

Quelle: `alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/module/NetworkModule.java`, `service/DataService.java`, `retrofit/DataUpdateApi.java`, `retrofit/ServerMessageApi.java`, `retrofit/TimeTableFallbackApi.java`; live abgefragt am 2026-08-25; Backend-Quellcode vollständig ausgewertet 2026-08-26: `alte apps/app.fsrfb4.de/data/index.php`, `data/admin/data.php`, `messages/messages.php`, `feedback/feedback.php`, `feedback/admin/api.php`, `feedback/admin/index.php`

**Authentifizierung:** Über INT-012 (Authentik, OpenID Connect) — siehe dort für den Ablauf; dieser Eintrag verweist nur, um Endpunktdetails nicht zu duplizieren.

**Eigentümer/Betreiber:** FSR FB4 selbst, auf einem eigenen Hetzner-VPS. Zugriffsverwaltung und Backup-Ziel: `specs/decisions/0017-zugriff-und-datensicherung-vps.md`.

**Verfügbarkeit:** Betriebsverantwortung liegt beim FSR FB4 selbst, nicht bei einem Dritten. Konkrete Verfügbarkeitszusage (SLA gegenüber den Nutzenden) noch zu definieren.

**Cache-Regel (Vorschlag):** Für den Zwischenspeicher-Anteil (News): serverseitiger Abruf der Ursprungsquellen in festem Intervall, App fragt ausschließlich das eigene Backend ab, nie direkt `hemacode.de` oder OpenMensa. Mensa-Daten werden nicht zwischengespeichert: sie werden aus INT-020 durchgereicht, wobei die von dieser Quelle gesetzte Gültigkeitsdauer beachtet werden darf (Capability `backend-and-api`).

**Risiko:** Liegt im eigenen Verantwortungsbereich (Betrieb, Kapazität, Sicherheit), anders als bei den übrigen, extern betriebenen Schnittstellen. Kein Fremdbetriebsrisiko, aber voller Aufwand für Bau und Betrieb selbst zu tragen.

**Ersatzoption:** Nicht zutreffend — dies ist selbst die Ersatzoption für INT-003/INT-004 und die einzige Option für RATE/EVENT/HELFER.

**Status:** Betreiber geklärt (FSR FB4, Hetzner-VPS). Aufruf und Antwortstruktur stehen im OpenAPI-Vertrag, Authentifizierung über INT-012. Siehe Capability `backend-and-api` und `specs/decisions/0003-eigenes-backend-fuer-community-funktionen.md`.

#### Scenario: App fragt nie Drittquellen direkt ab
- **WHEN** die App News, Mensa-Speisepläne oder Raumtermine anzeigt
- **THEN** ruft sie ausschließlich das eigene Backend ab, nie `hemacode.de`, OpenMensa oder den FBWS direkt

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

### Requirement: INT-010 — Fachbereichs-Aktuelles (aktuelles-ni)

**Status: geklärt (2026-08-25).** Das System muss die Fachbereichs-Nachrichtenseite `aktuelles-ni` per HTML-Auswertung als Quelle für die Klassifizierung „FB-Aktuelles" laden. Herkunft: Alt: alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/util/NewsParserImpl.java.

**Zweck**
Liefert die Fachbereichs-Nachrichtenseite (Prüfungsinfos, Raumänderungen, Stellenausschreibungen, Fundsachen) als Quelle für die Klassifizierung „FB-Aktuelles" in NEWS. Entschieden 2026-08-25: `aktuelles-ni` wird als zusätzliche News-Quelle integriert, siehe Capability `news`.

**Aufruf**
```
GET https://www.inf.fh-dortmund.de/aktuelles-ni/seite
GET https://www.inf.fh-dortmund.de/aktuelles-ni/seite/{page}
```
`{page}` ist eine fortlaufende Seitenzahl für ältere Meldungen. Beide Formen liefern HTML, keinen strukturierten Feed.

**Antwortstruktur**
HTML. Die Android-Alt-App wertet sie mit Jsoup aus (`util/NewsParserImpl.java`): Vor dem Parsen wird `<p class='title'>` durch `<div><p class='title'>` ersetzt, um die flach ausgelieferten Meldungen in abgrenzbare Blöcke zu zerlegen. Für die Neuentwicklung ist die Feldzuordnung am aktuellen Seitenaufbau zu überprüfen, da sie sich seit der letzten Android-Version geändert haben kann.

**Authentifizierung:** Keine — öffentlich zugängliche Fachbereichsseite. **Eigentümer/Betreiber:** Fachbereich Informatik, FH Dortmund — nicht der FSR. **Verfügbarkeit:** Unbekannt, kein bekanntes SLA.

**Cache-Regel (Vorschlag):** Wie INT-003 (News-Feed): kurzfristig serverseitig cachen (Vorschlag: 15 Minuten bis 1 Stunde).

**Risiko:** Mittel. Da kein strukturierter Feed existiert, bleibt die Anbindung dauerhaft anfällig für Layout-Änderungen der Fachbereichsseite, außerhalb der Kontrolle des FSR — bestätigte Betriebsrealität der Android-Alt-App. Konsequenz: Die Auswertung gehört ins Backend (INT-008), nicht in die App — eine Anpassung an ein geändertes Seitenlayout ist dann eine Server-Änderung statt eines App-Updates. Die Auswertung muss bei unerwartetem Aufbau erkennbar fehlschlagen, statt leere oder verstümmelte Meldungen zu liefern (Capability `quality-and-testing`).

**Ersatzoption:** Keine bekannte Alternativquelle für dieselben Inhalte. Bei Ausfall: zuletzt erfolgreich ausgewerteter Stand weiter ausliefern, mit Alters-Hinweis.

**Status:** Geklärt. Vor Umsetzung bleibt lediglich die Feldzuordnung am aktuellen Seitenaufbau zu überprüfen.

Quelle: `alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/retrofit/NewsApi.java`, `util/NewsParserImpl.java`, `module/NetworkModule.java`, 2026-08-25

#### Scenario: Unerwarteter Seitenaufbau
- **WHEN** die HTML-Struktur der Fachbereichsseite von der erwarteten Form abweicht
- **THEN** schlägt die Auswertung im Backend erkennbar fehl, statt leere oder verstümmelte Meldungen auszuliefern

### Requirement: INT-011 — FSR-Event-Kalender (ICS)

**Status: Dienst geklärt, technische Details offen.** Das System muss die vom FSR redaktionell gepflegten Events als ICS-Kalender laden. Herkunft: NEU. Ersetzt die ursprünglich vorgesehene Backend-Redaktionsoberfläche für Events — entschieden 2026-08-25.

**Aufruf**
Google Calendar (entschieden 2026-08-25). Eine spätere Ablösung durch ein selbstgehostetes Produkt (z. B. CalDAV auf dem FSR-eigenen Hetzner-VPS) ist ausdrücklich vorgemerkt, aber nicht terminiert. Zugriff über die von Google Calendar bereitgestellte öffentliche ICS-Freigabe-URL des FSR-Kalenders, die das eigene Backend (INT-008) periodisch importiert.

**Antwortstruktur**
Standard-iCalendar-Format (RFC 5545): `VEVENT`-Komponenten mit u. a. `UID`, `SUMMARY`, `DTSTART`, `DTEND`, `LOCATION`, `DESCRIPTION`, `STATUS` (u. a. `CONFIRMED`, `CANCELLED`).

**Authentifizierung:** Abhängig vom gewählten Kalenderdienst. **Eigentümer/Betreiber:** FSR FB4 selbst. **Verfügbarkeit:** Abhängig vom gewählten Kalenderdienst, noch zu definieren.

**Cache-Regel (Vorschlag):** Periodischer Import durch das Backend (Vorschlag: alle 15–60 Minuten), App fragt ausschließlich das eigene Backend ab.

**Risiko:** Gering bis mittel: Der FSR kontrolliert die Inhalte selbst, die Infrastruktur liegt jedoch bei Google. Verknüpfung eines importierten ICS-Events mit optionalem Helferbedarf (Capability `event-volunteers`) erfolgt über `UID` (bestätigt).

**Ersatzoption:** Bei künftiger Ablösung: selbstgehostetes CalDAV auf dem Hetzner-VPS (vorgemerkt, nicht terminiert).

**Status:** Kalenderdienst geklärt (Google Calendar, 2026-08-25), Matching-Schlüssel für Helferbedarf-Verknüpfung bestätigt (`UID`). Noch offen: genaue Freigabe-URL/-Konfiguration.

#### Scenario: Abgesagtes Event
- **WHEN** ein `VEVENT` mit `STATUS:CANCELLED` importiert wird
- **THEN** kennzeichnet das System das Event als abgesagt

### Requirement: INT-012 — Authentik (Identitätsanbieter)

**Status: Anbieter entschieden, Federation zur FH ausstehend.** Das System muss Authentik als einzigen Identitätsanbieter für App, Admin-Oberfläche und Backend verwenden. Herkunft: NEU. Entschieden 2026-08-25, siehe `specs/decisions/0010-authentik-als-identitaetsanbieter.md`.

**Zweck**
Trägt das Konto, das für das Verfassen von Mensa-Bewertungen (RATE), die E-Key-Verwaltung (EKEY) und den Zugang zur Verwaltung (ADMIN) benötigt wird, und liefert zugleich die Rollenzugehörigkeit (FSR-Redaktion, Moderation) als Claim.

**Aufruf**
OpenID Connect, Authorization-Code-Fluss mit PKCE, Redirect über den Systembrowser. Die Instanz läuft eigenbetrieben auf demselben Hetzner-VPS wie INT-008; konkrete Issuer-URL, Client-Kennungen und Scopes werden bei Einrichtung festgelegt. Die Anbindung an die Hochschule erfolgt **nicht** aus der App, sondern als Upstream-Federation innerhalb von Authentik gegen den Microsoft-Mandanten der FH Dortmund. Für App und Backend ist dieser Upstream unsichtbar. Ausdrücklich ausgeschlossen bleibt jede Nachbildung eines Formular-Logins gegen ein Hochschulsystem, wie sie beide Alt-Apps praktizieren (INT-006, INT-017) — siehe Capability `security-and-privacy`.

**Antwortstruktur**
Standardkonform: ID-Token und Access-Token als JWT, Nutzerangaben über den Userinfo-Endpunkt. Rollen als Gruppen-Claim.

**Authentifizierung:** Gegenüber Authentik: das gewählte Anmeldeverfahren der Instanz. Solange die FH-Federation nicht steht, sind das eigene Authentik-Konten mit E-Mail-Verifizierung; danach die Weiterleitung an den FH-Mandanten.

**Eigentümer/Betreiber:** FSR FB4 selbst (Authentik-Instanz). Der Upstream-Mandant liegt bei der FH Dortmund.

**Verfügbarkeit:** Eigener Verantwortungsbereich, wie INT-008. Ein Ausfall betrifft alle kontogebundenen Funktionen gleichzeitig, auch neue Abrufe von Stundenplan- und Raumdaten (ADR 0022); kontofreie Lesefunktionen bleiben unberührt.

**Risiko:** Gering bis mittel. Verbleibendes Risiko ist der Eigenbetrieb einer weiteren sicherheitskritischen Komponente (Aktualisierung, Sicherung, Verfügbarkeit).

**Ersatzoption:** Nicht zutreffend — Authentik ist selbst die Ersatzoption für den zuvor angenommenen, ungeklärten Hochschul-SSO-Weg.

**Verwaltungs-API (Gruppen und Mitgliedschaft).** Für die Rollenzuweisung schreibt das Backend die Gruppenmitgliedschaft in Authentik über dessen REST-Verwaltungs-API unter `https://<instanz>/api/v3/`. Rollen sind Authentik-Gruppen; das Backend hält keine eigene Rollentabelle.

| Zweck | Aufruf (Authentik `api/v3`) | Ausgewertete Felder |
|---|---|---|
| Konto-ID zu einem Benutzernamen ermitteln | `GET core/users/?username={Benutzername}` | `results[].pk` (Ganzzahl), `results[].username` |
| Gruppen-ID zu einem Namen ermitteln | `GET core/groups/?name={Gruppenname}` | `results[].pk` (UUID), `results[].name` |
| Mitglieder einer Gruppe lesen | `GET core/groups/{pk}/` | `pk`, `name`, `users_obj[].pk` (Ganzzahl), `users_obj[].username`, `users_obj[].name` |
| Konto einer Gruppe hinzufügen | `POST core/groups/{pk}/add_user/` mit `{ "pk": "{kontoId}" }` | HTTP-Status |
| Konto aus einer Gruppe entfernen | `POST core/groups/{pk}/remove_user/` mit `{ "pk": "{kontoId}" }` | HTTP-Status |

Die Verwaltungsoberfläche listet Konten mit bestehender Rolle über den Gruppen-Lesepfad. Ein Konto **ohne** bisherige Rolle benennt die bedienende Person über den Benutzernamen; das Backend löst ihn über `core/users/?username=` zur `pk` auf, bevor Aussperrprüfung und Protokolleintrag darauf arbeiten. Eine bereits numerische Kennung wird ohne Auflösung übernommen.

**Authentifizierung (Verwaltungs-API):** Bearer-Token eines Authentik-Dienstkontos (Intent *API*) mit Schreibrecht auf die betreffenden Gruppen — am einfachsten Mitglied von `authentik Admins`. Token und Basis-URL kommen ausschließlich aus der Backend-Konfiguration bzw. einem Secret-Mechanismus, nie aus dem Quellcode oder einer Feature-Capability.

**Status dieser Teil-Schnittstelle:** Lesepfad **live verifiziert am 2026-09-03** gegen die eigenbetriebene Instanz `auth.tobtech.de`: `GET core/groups/?name=…` liefert je Gruppe `pk`/`name`, `GET core/groups/{pk}/` liefert `users_obj` mit genau den Feldern `pk`/`username`/`name`. Die Gruppen `FSR-Redaktion` und `Moderation` existieren. Der Schreibpfad (`add_user`/`remove_user`) und die Benutzernamen-Auflösung sind strukturell aus derselben API bekannt, ein Round-Trip gegen die Instanz steht noch aus. Vertragstest gegen diese Struktur: `AuthentikDirectoryContractTests`. Ohne konfigurierte API meldet das Backend die Rollenverwaltung als „nicht verfügbar" (503), statt still zu scheitern.

**Status:** Anbieter entschieden, OIDC-Discovery und Verwaltungs-API-Lesepfad gegen `auth.tobtech.de` verifiziert (2026-09-03). Offen: Zeitpunkt und Ergebnis der App-Registrierung im FH-Microsoft-Mandanten, welche Claims der Upstream liefert, und der Schreib-Round-Trip der Verwaltungs-API. Nichts davon blockiert die Umsetzung.

#### Scenario: Rollenverwaltung ohne konfigurierte API
- **WHEN** die Authentik-Verwaltungs-API nicht konfiguriert ist
- **THEN** meldet das Backend die Rollenverwaltung als nicht verfügbar (503), statt still zu scheitern

### Requirement: INT-014 — E-Key-Verwaltungstool (Postgres)

**Status: zu definieren.** Das System muss sich mit dem bestehenden E-Key-Verwaltungstool integrieren, statt eine eigene parallele Datenhaltung aufzubauen. Herkunft: NEU.

**Zweck**
Bestehendes, vom FSR bereits eigenständig betriebenes Tool zur Verwaltung von E-Key-Ausgaben, Berechtigungen und Status — System der Wahrheit für alle E-Key-Daten. Das neue App-Backend (INT-008) integriert sich hiermit (entschieden 2026-08-25, siehe Capability `e-key`).

**Aufruf**
Unbekannt, ob das Tool eine API bereitstellt oder ob ausschließlich direkter Datenbankzugriff auf die zugrunde liegende Postgres-Instanz vorgesehen ist. Direkter Datenbankzugriff zweier unabhängiger Anwendungen ohne vermittelnde API ist riskant (Schema-Kopplung) und vor Umsetzung zu klären.

**Antwortstruktur:** Unbekannt. **Authentifizierung:** Unbekannt. **Eigentümer/Betreiber:** FSR FB4 (bestehendes, unabhängiges Tool). **Verfügbarkeit:** Unbekannt.

**Risiko:** Mittel bis hoch, solange unverifiziert: Bei direktem Datenbankzugriff kann eine Schema-Änderung im bestehenden Tool das neue Backend unbemerkt brechen.

**Ersatzoption:** Keine — dieses Tool ist die einzige Quelle für E-Key-Daten.

**Status:** Zu definieren: Aufruf-/Integrationsart, Antwortstruktur, Authentifizierung. Klärung durch FSR FB4 und technische Leitung vor Umsetzung von Capability `e-key`.

#### Scenario: Schema-Änderung im Fremdtool
- **WHEN** eine vertragliche/versionierte Schnittstelle statt direktem Datenbankzugriff besteht
- **THEN** erkennt das Backend eine Schema-Abweichung, statt unbemerkt zu brechen

### Requirement: INT-015 — Mensa-API des ITMC (TU Dortmund) (abgelöst durch INT-020)

**Status: abgelöst durch INT-020 (entschieden 2026-09-22).** Das System hat Speisepläne, Gerichtskategorien und Zusatzstoff-/Allergenschlüssel über die ITMC-API geladen. Ersetzte INT-004, ersetzt durch INT-020. Herkunft: Alt: alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/retrofit/MenuApi.java.

**Aufruf**
```
GET https://mobil.itmc.tu-dortmund.de/canteen-menu/v3/canteens/{id}/{date}
GET https://mobil.itmc.tu-dortmund.de/canteen-menu/v3/canteens/{id}
GET https://mobil.itmc.tu-dortmund.de/canteen-menu/v3/types
GET https://mobil.itmc.tu-dortmund.de/canteen-menu/v3/additives
GET https://mobil.itmc.tu-dortmund.de/canteen-menu/v3/categories
```
`{id}` ist die ITMC-Mensakennung (Feld `quelleId` der Mensa-Stammdaten, z. B. `341` für die Hauptmensa), `{date}` ein Datum `YYYY-MM-DD`. INT-020 verwendet dieselbe Kennung, weil beide Quellen die Verbrauchsortnummer des Studierendenwerks führen.

**Antwortstruktur (verifiziert 2026-09-03)**
`GET /canteens/{id}/{date}` → JSON-**Liste** von Gerichten. `GET /canteens/{id}` → JSON-**Objekt**, Schlüssel = Datum `YYYY-MM-DD`, Wert = dieselbe Gerichtsliste.

Gericht-Objekt:

| Feld | Typ | Bedeutung |
|---|---|---|
| `title` | Objekt `{de, en}` | Bezeichnung des Gerichts. Zusatzstoff-/Allergen-Codes stehen zusätzlich inline in Klammern; mehrteilige Gerichte trennen die Komponenten mit ` \| ` |
| `type` | Liste von Strings | Kennzeichnungen des Gerichts, Schlüssel aus `/types` |
| `additives` | Liste von Strings | Zusatzstoff-/Allergen-Codes, Schlüssel aus `/additives` |
| `category` | String | numerischer Kategorie-Code (nicht anzeigetauglich; für die Anzeige dient `counterNames`). Über `/categories` teilweise auflösbar, aber nicht vollständig |
| `price` | Objekt `{student, staff, guest}` | Preise als **String** mit Komma-Dezimaltrennung und Euro-Zeichen, Beispiel `"3,30 €"` — clientseitig zu parsen |
| `counter` | String \| fehlt | Ausgabestelle, unlokalisiert. Bei manchen Verbrauchsorten (Food Fakultät, Kennung 474) fehlt das Feld ganz |
| `counterNames` | Objekt `{de, en}` \| `null` | zweisprachige Anzeigekategorie; für die getrennte Beilagen-Darstellung maßgeblich. Bei der Food Fakultät durchgängig `null` |
| `dispoId` | String | interne Kennung des Dispositionssatzes |
| `position` | Zahl | Sortierreihenfolge innerhalb des Tages |

`GET /types`, `GET /additives` und `GET /categories` → je JSON-Liste von `{ "id": String, "name": { "de": String, "en": String } }`. Damit trug diese Quelle die Zweisprachigkeit ohne eigene Übersetzungsarbeit. `/categories` (Stand 2026-09-04: elf Einträge) deckte die `category`-Codes der Food-Fakultät-Gerichte nicht ab und wurde deshalb nicht als Kategoriequelle genutzt — die Anzeigekategorie kam aus `counterNames`/`counter`, fehlte beides, entfiel sie.

`GET /canteens/474` (Food Fakultät), Prüfung 2026-09-04: lieferte für den aktuellen Tag 27 Gerichte mit vollständigen `title`, `type`, `additives`, `price` und `position`, aber ohne `counter` und mit `counterNames: null`.

`GET /canteens/{id}/openings/all` antwortete am 2026-09-03 mit **HTTP 500** und wurde nicht verwendet. Die Öffnungszeiten je Mensa und Wochentag kamen deshalb aus gepflegten Stammdaten — genau diese Ersatzlösung verfiel und ist mit INT-020 entfallen.

**Authentifizierung:** Keine. **Eigentümer/Betreiber:** ITMC (IT und Medien Centrum) der TU Dortmund. Offizieller Hochschulbetrieb, keine private Infrastruktur. **Verfügbarkeit:** Nicht vertraglich zugesagt, aber institutionell betrieben und produktiv von der Android-Alt-App genutzt. Live-Abfrage am 2026-08-25: Status 200 in rund 0,2 Sekunden.

**Cache-Regel:** Gegenstandslos. Der serverseitige Zwischenspeicher, auf den sie sich bezog, ist mit INT-020 entfallen.

**Risiko:** Gering bis mittel. Deutlich niedriger als INT-004: offizieller Hochschulbetreiber statt privater Vermittler, TLS statt Klartext, Primärquelle statt Weiterreichung. Verbleibend: keine erkennbare Versionszusage über `v3` hinaus, kein SLA.

**Ablösegrund (2026-09-22):** INT-020 liefert dieselben Inhalte und zusätzlich Öffnungszeiten, Ausgabezeiten, Schließtage samt Klartextgrund, Standortangaben aus dem CMS, die Trennung von Allergenen und Zusatzstoffen sowie CO₂-Klassen. Damit entfällt die Handpflege der Öffnungszeiten, deren Verfall am 2026-09-22 belegt wurde (Hauptmensa freitags: gepflegt `11:30 - 14:00`, tatsächlich `11:30 - 14:15`). Zudem liegt INT-020 im eigenen Verantwortungsbereich des FSR, während INT-015 die Versionszusage über `v3` hinaus offenließ.

**Ersatzoption:** **INT-020** (Mensa-API des FSR). Weiterhin denkbar: OpenMensa oder die Speiseplanseiten des Studierendenwerks (`stwdo.de`).

**Zugehörige Stammdaten:** Die Zuordnung von Mensa-Kennung zu Anzeigename, Standardauswahl und Anzeigereihenfolge wird weiterhin vom eigenen Backend gepflegt (siehe INT-008 und Capability `admin`); Öffnungszeiten werden es nicht mehr, sie kommen aus INT-020.

Quelle: `alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/retrofit/MenuApi.java`, `service/MenuService.java`, `module/NetworkModule.java`, `assets/canteens.json`; live abgefragt am 2026-08-25, Feldstruktur verifiziert am 2026-09-03, Food-Fakultät (474) verifiziert am 2026-09-04; abgelöst am 2026-09-22

#### Scenario: Verbrauchsort ohne Ausgabestellen-Gliederung
- **WHEN** ein Verbrauchsort wie die Food Fakultät (474) `counter` und `counterNames` nicht liefert
- **THEN** verarbeitet das System die Gerichte trotzdem vollständig, ohne Kategorieüberschrift

#### Scenario: Nachweis der Ablösung
- **WHEN** geprüft wird, ob die Neuentwicklung Mensa-Speisepläne über INT-015 lädt
- **THEN** trifft das nicht mehr zu — der Bezug läuft über INT-020

### Requirement: INT-016 — Nachrichten des Fachbereichs Wirtschaft (FB9)

**Status: bestätigt, produktiv in der Android-Alt-App, nicht im Umfang der Neuentwicklung.** Herkunft: Alt: alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/util/NewsEconomyParserImpl.java.

**Zweck**
Liefert Studien-Nachrichten des Fachbereichs Wirtschaft (FB9). Beantwortet die bislang offene Frage aus `specs/product/legacy-inventory.md` Abschnitt 4, ob die Android-Alt-App tatsächlich zwei getrennte News-Quellen führt: Sie tut es — mit eigenem Endpunkt, eigenem Parser (`NewsEconomyParserImpl`), eigenem Datenmodell und eigener Ansicht.

**Aufruf**
```
GET https://www.inf.fh-dortmund.de/de/fb/9/studiengaenge/400/aktuelles_stud.php
```

**Antwortstruktur:** HTML, wie INT-010. Eigene Auswertung, da der Seitenaufbau von `aktuelles-ni` abweicht.

**Authentifizierung:** Keine. **Eigentümer/Betreiber:** FH Dortmund, Fachbereich Wirtschaft (FB9) — weder FSR FB4 noch Fachbereich Informatik. **Verfügbarkeit:** Nicht dokumentiert, kein SLA.

**Risiko:** Mittel, aus denselben Gründen wie INT-010. Zusätzlich fachlich: Die Zielgruppe der App ist laut `specs/product/vision.md` der Fachbereich Informatik; FB9-Nachrichten betreffen nur den Teil der Studierenden in Verbund- und Wirtschaftsinformatik-Studiengängen.

**Ersatzoption:** Verzicht auf diese Quelle, ersatzweise externer Link.

**Status:** Bestätigt. Ob die Quelle in die Neuentwicklung übernommen wird, entscheidet Capability `news` — sie ist im aktuellen Umfang nicht vorgesehen, der Befund ist hier festgehalten, damit die Entscheidung auf Tatsachen statt auf Vermutung beruht.

Quelle: `alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/retrofit/NewsApi.java`, `util/NewsEconomyParserImpl.java`, `fragments/news/NewsEconomyFragment.java`, 2026-08-25

#### Scenario: Nicht in die Neuentwicklung übernommen
- **WHEN** die Neuentwicklung Nachrichtenquellen zusammenstellt
- **THEN** wird INT-016 nicht eingebunden, sofern Capability `news` das nicht ausdrücklich ändert

### Requirement: INT-017 — HIS-Portal der FH Dortmund (Semesterticket-Bezug, ausgeschlossen)

**Status: Verfahren bekannt, Nutzung ausgeschlossen.** Das System darf dieses Verfahren nicht nachbilden, da es Passwort-Replay gegen ein Hochschulsystem voraussetzt. Herkunft: Alt: bewusst verworfen.

**Zweck**
Bezugsweg für das NRW-Semesterticket als PDF. Die Android-Alt-App lädt das Ticket darüber automatisch herunter — die Funktion, die Capability `semester-ticket` als priorisierten Spike führt. Dieser Eintrag dokumentiert das Verfahren, damit die Entscheidung dagegen nachvollziehbar bleibt.

**Aufruf**
```
POST https://portal.fh-dortmund.de/qisserver/rds?state=user&type=1&category=auth.login
GET  https://portal.fh-dortmund.de/qisserver/pages/fhdo/cm/stu/fhService/start.xhtml?_flowId=fhService-flow
POST https://portal.fh-dortmund.de/qisserver/pages/fhdo/cm/stu/fhService/start.xhtml?_flowId=fhService-flow&_flowExecutionKey=e1s1
GET  https://portal.fh-dortmund.de/qisserver/rds?state=user&type=3&category=auth.logout
```
Anmeldung über die Formularfelder `asdf` (Benutzername) und `fdsa` (Passwort), Sitzung über Cookies. Der Ticket-Bezug läuft anschließend über einen mehrstufigen Formularablauf, dessen Felder aus der vorher geladenen Seite ausgelesen werden.

**Antwortstruktur:** HTML für Anmeldung und Formularablauf, PDF für den eigentlichen Download.

**Authentifizierung:** Benutzername und Passwort des Hochschulkontos, im Formular übertragen. Die Android-Alt-App speichert beide geräteseitig über den Android-Keystore verschlüsselt (`util/UserCredentialsHelper.java`, `util/Cryptography.java`) und sendet sie über einen Hintergrund-Worker (`worker/TicketDownloadWorker.java`) wiederholt erneut.

**Eigentümer/Betreiber:** FH Dortmund. Dasselbe Portal beherbergt auch HISinOne (INT-006). **Verfügbarkeit:** Nicht dokumentiert.

**Risiko:** **Hoch, und zwar unabhängig von der technischen Umsetzung.** Das Verfahren erfordert, dass die App das Hochschulpasswort entgegennimmt, dauerhaft vorhält und wiederholt erneut sendet — genau das Muster, das Capability `security-and-privacy` und Capability `backend-and-api` ausschließen. Die geräteseitige Verschlüsselung mildert das Risiko, beseitigt es aber nicht: Ein Passwort, das die App entschlüsseln kann, um es zu senden, ist ein Passwort, das die App im Klartext verarbeitet. Hinzu kommt die Bindung an einen undokumentierten Formularablauf mit fest verdrahtetem `_flowExecutionKey`, der bei jeder Portal-Aktualisierung brechen kann.

**Ersatzoption:** Manueller Import des Ticket-PDFs durch die Nutzerin, wie in beiden Alt-Apps ebenfalls vorhanden.

**Status:** **Für die Neuentwicklung ausgeschlossen** (entschieden 2026-08-25). Zunächst ist mit der Authentik-Federation (INT-012) zu prüfen, ob sich das Ticket über einen offiziellen, tokenbasierten Weg beziehen lässt; bis dahin bleibt es beim manuellen Import. Der Komfortverlust gegenüber dem Stand der Android-Alt-App wird bewusst in Kauf genommen und ist in Capability `semester-ticket` dokumentiert.

**Nebenbefund zum Ticket-Zuschnitt.** Die Koordinaten für den Bildausschnitt des Tickets liegen in der Android-Alt-App nicht im Quellcode, sondern kommen als Fernkonfiguration vom bestehenden Backend (`ticket_rect_coordinates`, live abgefragt am 2026-08-25: `[161, 148, 555, 350]`). Das löst den in `specs/product/legacy-inventory.md` als M-010 geführten Mangel der Flutter-Alt-App und ist als Muster übernehmenswert, unabhängig davon, wie das PDF ins Gerät gelangt.

Quelle: `alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/retrofit/HisApi.java`, `util/TicketUtil.java`, `util/UserCredentialsHelper.java`, `worker/TicketDownloadWorker.java`, `module/NetworkModule.java`, 2026-08-25

#### Scenario: Kein automatischer Ticket-Bezug
- **WHEN** die Neuentwicklung das Semesterticket bereitstellt
- **THEN** verwendet sie den manuellen PDF-Import, niemals gespeicherte Hochschul-Zugangsdaten

### Requirement: INT-018 — GlitchTip (Fehlertelemetrie)

**Status: geplant.** Das System muss App- und Backend-Fehlerberichte selbstbetrieben sammeln. Herkunft: NEU, siehe `specs/decisions/0014-selbstbetriebene-fehlertelemetrie.md`.

**Zweck**
Selbstbetriebene Sammlung von App- und Backend-Fehlerberichten, damit das FSR-Team von Produktionsfehlern erfährt, ohne auf zufällige Nutzermeldungen angewiesen zu sein.

**Aufruf**
Sentry-kompatibles Ereignis-Protokoll (DSN-basiert), über die offiziellen SDKs `@sentry/react-native` (App) bzw. ein `Sentry`-NuGet-Paket mit Serilog (Backend). Genaue Endpunkt-URL entsteht bei Einrichtung der Instanz.

**Antwortstruktur:** Nicht zutreffend für die Richtung App/Backend → GlitchTip (reiner Schreibpfad); Auswertung erfolgt über die GlitchTip-eigene Oberfläche.

**Authentifizierung:** Projektgebundener DSN-Schlüssel je Client (App, Backend), analog dem Sentry-Protokoll.

**Eigentümer/Betreiber:** FSR FB4 selbst, auf demselben Hetzner-VPS wie INT-008/INT-012. **Verfügbarkeit:** Eigener Verantwortungsbereich; ein Ausfall der Instanz verhindert nur die Fehlerübermittlung, beeinträchtigt keine fachliche Funktion der App.

**Risiko:** Gering. Zusätzlicher selbstbetriebener Dienst mit Update-/Sicherungspflicht (wie Authentik), aber ohne fachliche Abhängigkeit einer App-Funktion davon.

**Ersatzoption:** Sentry SaaS — verworfen, siehe `specs/decisions/0014-selbstbetriebene-fehlertelemetrie.md` (wäre ein Drittanbieter im Sinne der Capability `security-and-privacy`).

**Status:** Geplant. Einrichtung Teil von Schritt 0 der Roadmap.

Quelle: `specs/decisions/0014-selbstbetriebene-fehlertelemetrie.md`

#### Scenario: Instanzausfall
- **WHEN** die GlitchTip-Instanz nicht erreichbar ist
- **THEN** bleibt jede fachliche App-Funktion unbeeinträchtigt; nur die Fehlerübermittlung entfällt

### Requirement: INT-020 — Mensa-API des FSR (mensa.fb4.it)

**Status: bestätigt, live erprobt.** Das System muss Speisepläne, Öffnungszeiten, Schließtage, Mensa-Stammdaten und das Verzeichnis der Kennzeichnungen über die vom FSR betriebene Mensa-API laden. Ersetzt INT-015. Herkunft: Recherche: `mensa.fb4.it` (OpenAPI 3.1 unter `/openapi.json`, Fassung 0.2.0; live abgefragt, Feldstruktur und Öffnungsangaben verifiziert, Legende nach ihrer Erweiterung um `labelEn`/`noteEn` am 2026-09-24 erneut geprüft), 2026-09-22.

**Aufruf**
```
GET https://mensa.fb4.it/canteens
GET https://mensa.fb4.it/canteens/{id}
GET https://mensa.fb4.it/canteens/{id}/menu
GET https://mensa.fb4.it/canteens/{id}/menu/{date}
GET https://mensa.fb4.it/canteens/{id}/hours
GET https://mensa.fb4.it/legend
GET https://mensa.fb4.it/health
GET https://mensa.fb4.it/openapi.json
```
`{id}` ist die Verbrauchsortnummer des Studierendenwerks (z. B. `341` für die Hauptmensa) — **dieselbe Kennung wie das Feld `quelleId` der Mensa-Stammdaten und wie die Mensakennung von INT-015**, weshalb die Ablösung keine Neuschlüsselung bestehender Auswahlen erfordert. `{date}` ist ein Datum `YYYY-MM-DD` oder das Schlüsselwort `today`.

**Antwortstruktur (verifiziert 2026-09-22)**

`GET /canteens` → `{ updated, canteens[] }`. Mensa-Objekt:

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | Zahl | Verbrauchsortnummer |
| `name` | String | Name aus dem CMS, ersatzweise der Küchenname der Quelle |
| `slug` | String \| fehlt | Kurzkennung der Website |
| `address` | String \| fehlt | Anschrift |
| `description` | String \| fehlt | Beschreibung der Mensa |
| `url` | String \| fehlt | Seite der Mensa auf `stwdo.de` |
| `mapsUrl` | String \| fehlt | Verweis auf die Lage in einem Kartendienst |
| `hasMenu` | Boolean | ob die Mensa der Speiseplan-API bekannt ist. Sagt **nicht**, ob gerade Gerichte angeboten werden |

`GET /canteens/{id}/menu` → `{ canteen, days[] }` über die vorliegenden Tage; `GET /canteens/{id}/menu/{date}` → `{ canteen, date, categories[] }` für einen Tag. Ein Tag ohne Angebot ist kein Fehler, sondern liefert `categories: []`. Kategorie-Objekt: `{ id, name, meals[] }`. Gericht-Objekt:

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | Zahl | eindeutig über alle Mensen und Tage. **Nicht stabil**: dasselbe Gericht trägt an einem anderen Tag eine andere Kennung — als Bindeglied zu Bewertungen und Fotos untauglich |
| `name` | String | erste Beschreibungszeile ohne Allergencodes |
| `nameEn` | String \| fehlt | englische Fassung; fehlte am 2026-09-22 bei 10 von 73 geprüften Gerichten |
| `lines` | Liste von Strings | Beschreibung, eine Komponente je Eintrag. Entspricht zusammengefügt mit ` \| ` dem Rohtitel von INT-015 |
| `linesEn` | Liste von Strings \| fehlt | englische Fassung |
| `prices` | Objekt `{student, staff, guest}` | Preise als **Zahl** in Euro — anders als bei INT-015 nicht als String zu parsen |
| `tags` | Liste von Strings | Ernährungs- und Herkunftskennzeichen, Klartext über `/legend` |
| `additives` | Liste von Strings | Zusatzstoff- **und** Allergennummern, Klartext über `/legend` |
| `co2Class` | `A` \| `B` \| `C` \| `E` \| fehlt | CO₂-Klasse. Nur `A` gilt als Klimateller und erscheint zusätzlich als Tag `climate-plate` |

`GET /canteens/{id}/hours` → `{ canteen, today, forecast[], week[], closures[] }`. `today` ist `{ date, isOpen, reason? }` mit einem Klartextgrund wie `"Restaurant-Schließtag: Betriebsferien"`. `forecast` sind sieben Tage ab heute, `week` der reguläre Wochenplan ohne Datumsbezug. Ein Tageseintrag trägt `isOpen` sowie, wenn geöffnet, `open`/`close` und — **nur bei Abweichung** — zusätzlich `servingOpen`/`servingClose` für die Essensausgabe. `closures` sind die Schließtage der nächsten 30 Tage als `{ label, date? , from?, to?, isHoliday, scope }`; `scope` ist `global` (alle Häuser) oder `canteen` (nur diese Mensa), und entweder `date` oder das Paar `from`/`to` ist gesetzt.

`GET /legend` → `{ tags[], additives[], allergens[], climate[], note?, noteEn? }`, je Eintrag `{ code, label, labelEn? }`. Stand 2026-09-22: 10 Kennzeichen, 11 Zusatzstoffe (`1`–`11`), 27 Allergene (`20`–`33`, mit Unterschlüsseln `20a`–`20f` für Gluten und `27a`–`27h` für Nüsse) und 4 CO₂-Klassen. **Diese Quelle trennt Allergene von Zusatzstoffen**, was INT-015 nicht tat; im Gericht-Objekt stehen beide gemeinsam unter `additives` und werden erst über die Legende zugeordnet.

`labelEn` kam am 2026-09-24 hinzu (nachgeprüft am selben Tag: alle 52 Einträge tragen sie) und ist damit die einzige Feldänderung der Quelle seit der Verifikation vom 2026-09-22; die Fassung blieb `0.2.0`. `label` ist die maßgebliche, deutsche Fassung, `labelEn` eine Übersetzung der Quelle selbst — fehlt sie zu einem Code, tritt `label` an ihre Stelle. Damit trägt die Quelle die Zweisprachigkeit der Klartexte wieder selbst, wie es INT-015 mit `{de, en}` tat, und die App braucht keine eigene Übersetzung der 48 Klartexte (Capability `canteen`, Requirement „Gerichtskategorien und Zusatzstoffhinweise in Oberflächensprache").

`GET /health` → `{ status, canteens, meals, cache, lastFailure? }`. `status` ist `ok`, `degraded` (ein Abruf schlug fehl) oder `cold` (noch nichts geladen). **Überalterung zeigt `status` nicht an:** bei der Prüfung am 2026-09-22 meldete er `ok`, während die Speisepläne 6,7 Tage alt waren. Maßgeblich für das Datenalter ist deshalb `cache.<gruppe>.updated` beziehungsweise das `updated` der jeweiligen Antwort, nicht `status`.

**Befunde der Datenprüfung vom 2026-09-22** (alle 15 Standorte, 105 Tag/Mensa-Paare, Öffnungsangaben gegen Speiseplan abgeglichen): Kein Fall, in dem die Schnittstelle eine Mensa als geschlossen führte, während ihr Speiseplan Gerichte enthielt. Drei Standorte führen `hasMenu: false` und sind dennoch geöffnet. Die Schließtagsangaben stimmen taggenau mit dem Speiseplanbeginn überein (Mensa Süd: Betriebsferien bis 04.10., Speiseplan ab 05.10.). Der Speiseplan enthält **nie** Wochenendtage, auch nicht für die samstags geöffneten Standorte Canapé (Iserlohn) und Snack it (Hagen) — er kann eine Wochenendöffnung weder bestätigen noch widerlegen. Der Speiseplan-Horizont schwankt je Mensa zwischen 4 und 11 Tagen. 5 von 73 geprüften englischen Komponentenzeilen trugen entgegen der Zusage der Quelle noch inline stehende Code-Klammern, darunter den in der Legende nicht vorhandenen Code `281`.

**Authentifizierung:** Keine. **Eigentümer/Betreiber:** FSR FB4 selbst; Quellcode unter `Fachschaftsrat-Informatik-FH-Dortmund/mensa-api` (ein Go-Binary ohne Abhängigkeiten außerhalb der Standardbibliothek). Die dahinterliegende Primärquelle ist die Speiseplan-API des Studierendenwerks Dortmund, ergänzt um Standortangaben aus dessen CMS. **Verfügbarkeit:** Eigener Verantwortungsbereich, keine Zusage gegenüber Dritten nötig.

**Cache-Regel:** Die Schnittstelle ist selbst ein Zwischenspeicher und setzt auf jede Antwort `Cache-Control: public, max-age=300`. Das eigene Backend hält **keinen** eigenen Bestand vor und führt keinen eigenen Auffrischungslauf, sondern reicht je Anfrage durch und darf dabei die angegebene Gültigkeitsdauer beachten (Capability `backend-and-api`). Die App ruft INT-020 nie selbst ab (Capability `architecture`). Zu beachten: die Schnittstelle lädt **erst auf Anfrage**; nach einer längeren Ruhephase dauert der erste Abruf rund eine Sekunde, jeder weitere wenige Millisekunden (gemessen 0,11 s am 2026-09-22).

**Risiko:** Gering. Eigener Betrieb statt Fremdabhängigkeit, TLS, Quellcode offen und ohne Fremdabhängigkeiten. Verbleibend: die Schnittstelle ist ein einzelner Dienst ohne Ausfallsicherung, und da das eigene Backend keinen Bestand mehr vorhält, ist die einzige Rückfallebene bei ihrem Ausfall der gerätelokale Zwischenspeicher der App.

**Ersatzoption:** Die Speiseplanseiten des Studierendenwerks (`stwdo.de`) oder OpenMensa. INT-015 bleibt als abgelöster Eintrag dokumentiert und wäre technisch weiterhin verfügbar.

**Zugehörige Stammdaten:** Anzeigereihenfolge und Standardauswahl der Mensen sind **nicht** Teil dieser Schnittstelle, sondern werden vom eigenen Backend gepflegt (siehe INT-008 und Capability `admin`). Öffnungszeiten, Anschrift, Beschreibung und Kartenverweis stammen dagegen aus dieser Schnittstelle und werden nicht mehr gepflegt.

Quelle: `https://mensa.fb4.it/openapi.json` (Fassung 0.2.0), Repository `Fachschaftsrat-Informatik-FH-Dortmund/mensa-api`; live abgefragt, Feldstruktur und Öffnungsangaben verifiziert am 2026-09-22, Legende nach ihrer Erweiterung um `labelEn`/`noteEn` erneut verifiziert am 2026-09-24

#### Scenario: Standort ohne Speiseplan
- **WHEN** ein Standort `hasMenu: false` führt und seine Öffnungsangaben ihn als geöffnet ausweisen
- **THEN** verarbeitet das System ihn als geöffnete Mensa ohne Speiseplan, nicht als geschlossene

#### Scenario: Klartext ohne englische Fassung
- **WHEN** die Legende zu einem Code keine englische Fassung führt und die Oberflächensprache Englisch ist
- **THEN** zeigt das System die deutsche Fassung dieses Codes an, statt den Klartext leer zu lassen

#### Scenario: Datenalter trotz unauffälligem Zustand
- **WHEN** `GET /health` den Zustand `ok` meldet, der gemeldete Stand der Daten aber älter ist als deren Gültigkeitsdauer
- **THEN** wertet das System den gemeldeten Stand aus und nicht den Zustand allein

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

### Requirement: INT-012 — Löschseite für das eigene Konto

Das System muss für die Kontolöschung die Löschseite der Authentik-Instanz im Systembrowser öffnen. Herkunft: NEU, Change `kontoloeschung`, 2026-12-23.

**Aufruf:** `GET https://<instanz>/if/flow/fb4-konto-loeschen/`, Instanz wie der konfigurierte Issuer. Der Ablauf verlangt eine bestehende Anmeldung im selben Browser, zeigt den Benutzernamen, fragt nach und löscht dann das angemeldete Konto. Administratorkonten von Authentik weist er ab.

**Neue Anmeldung davor:** Autorisierungsanfrage wie bei der Anmeldung, zusätzlich `prompt=login`.

**Rückleitung nach der Löschung:** `fb4://auth?konto=geloescht`.

**Einrichtung:** Blueprint `deploy/authentik/blueprints/fsr-kontoloeschung.yaml`.

**Status:** Verhalten am Quellcode von Authentik geprüft (Recherche: github.com/goauthentik/authentik, 2026-12-23): Mit dem Konto entfallen dessen Refresh-Token. Ein Durchlauf gegen die eigene Instanz steht aus.

#### Scenario: Löschseite öffnen
- **WHEN** die App die Löschseite öffnet
- **THEN** ruft sie sie auf derselben Instanz auf, gegen die sie anmeldet

## Entfallene Anforderungen (historisch)

### Ehemals INT-019 — FBWS Gruppenkennung zur Matrikelnummer

Status: entfallen (entschieden 2026-12-22, ADR 0022).

**Grund.** Der Aufruf ist von außerhalb der Hochschule nicht mehr möglich; über das eigene Backend würden Matrikelnummern verarbeitet.

**Ersetzt durch:** Eingabe der Gruppenkennung von Hand (Capability `schedule`).

### Ehemals INT-013 — Prüfungsplan (Intranet-Excel)

Status: entfallen (entschieden 2026-09-06). Herkunft des ursprünglichen Eintrags: Recherche: resources/pplan.xlsx, 2026-08-25.

**Grund.** Der offizielle Prüfungsbestand wird seit dem 2026-09-06 aus dem Raumplan (INT-009) abgeleitet, den das Backend ohnehin alle paar Minuten abruft; Prüfungen erscheinen dort als Einträge mit `eventType: "Event"` und dem Namensmuster `Prüfung <Modulnummer> <Bezeichnung>`. Der zweistufige manuelle Weg — Download aus dem Intranet durch eine FSR-Person, Upload in das eigene Backend — entfällt damit vollständig. Ausschlaggebend war nicht der Aufwand des einzelnen Vorgangs, sondern seine Abhängigkeit von einer jährlich wechselnden ehrenamtlichen Person: dieselbe Konstruktion, an der das abgelöste Backend `app.fsrfb4.de` gescheitert ist.

**Ersetzt durch:** INT-009 als Quelle, ausgewertet im Backend (Capability `backend-and-api`, „Ableitung des Prüfungsbestands aus dem Raumplan").

**Was dabei verloren geht.** Die Excel-Matrix trug die Zuordnung Prüfung → Studiengang, Vertiefung, Prüfungsordnung und Fachsemester. INT-009 liefert sie nicht. Für Prüfungen zu Veranstaltungen des eigenen Plans ist das folgenlos (Zuordnung über die Modulnummer); Nachholprüfungen außerhalb des Plans sind nur noch über Bezeichnung oder Modulnummer auffindbar.

**Die Formatanalyse bleibt erhalten**, damit ein Rückweg nicht neu erarbeitet werden muss, falls sich der Raumplan-Bestand als lückenhaft erweist. Die fünf realen Jahrgangsdateien (WiSe 2023/24 bis SoSe 2026) liegen weiterhin unter `resources/`.

<details>
<summary>Ursprünglicher Eintrag (Stand 2026-08-25)</summary>

#### INT-013 — Prüfungsplan (Intranet-Excel)

**Status: zu definieren.** Das System muss den offiziellen Prüfungsplan über einen halbautomatischen Excel-Import verarbeiten, da kein automatisierter API-Zugriff möglich ist. Herkunft: Recherche: resources/pplan.xlsx, 2026-08-25.

**Zweck**
Liefert den offiziellen Prüfungsplan (Termine, keine Ergebnisse) des Fachbereichs als Grundlage für die Prüfungsauswahl im Stundenplan (Capability `schedule`). Nicht zu verwechseln mit HISinOne/INT-006 (Notenergebnisse).

**Aufruf**
Der Fachbereich veröffentlicht den Prüfungsplan als Excel-Datei zu einem variablen Zeitpunkt während der Vorlesungszeit auf einer Intranet-Seite, die einen Hochschul-Login voraussetzt, den weder App noch Backend besitzen (Passwort-Replay ist ausgeschlossen, Capability `security-and-privacy`). Der Zugriff ist deshalb **kein automatisierter API-Aufruf**, sondern ein zweistufiger, halbautomatischer Vorgang: Ein FSR-Mitglied oder Admin lädt die Datei manuell aus dem Intranet herunter und lädt sie anschließend in das eigene Backend hoch (Capability `backend-and-api`), das die Datei parst und weiterverarbeitet.

**Antwortstruktur**
Excel-Datei, ein Arbeitsblatt `PP`. Fünf reale Dateien der Jahrgänge WiSe 2023/24 bis SoSe 2026 liegen unter `resources/` vor.

| Bereich | Inhalt |
|---|---|
| Kopfzeilen | Semesterbezeichnung, `Stand:`-Datum, Prüfungszeitraum, Farblegende |
| Zeilenachse | je Prüfung eine Zeile: `Anmeldezeitraum`, `WT`, `Datum`, `Zeit`, `Raum` (mehrzeilig), `Num.`, `Name`, `Prüfer/in` |
| Spaltenachse ab Spalte I | Matrix aus Studiengang × Vertiefung × Prüfungsordnung |
| Zellwerte der Matrix | Fachsemester als Zahl oder Wahlkategorie als Kürzel (`1`, `2`, `4`, `5`, `W`, `Fo`, `Pr`) |
| Trennzeilen | Zeilen mit Datum, aber ohne Prüfungsangaben, die Tagesabschnitte gliedern |

Drei Eigenschaften erschweren den Import: Die Kopfzeilen-Position schwankt zwischen den Jahrgängen, die Spaltenzahl variiert (33 bis 44), und Zellhintergrundfarben tragen Bedeutung — ein Import, der nur Zellwerte liest, verliert diese Information. Fachlich wertvoll ist die Matrix: Sie liefert die Zuordnung Prüfung → (Studiengang, Vertiefung, Prüfungsordnung, Fachsemester).

**Authentifizierung:** Hochschul-Intranet-Login für den manuellen Download durch den Admin — betrifft nur diesen manuellen Schritt. **Eigentümer/Betreiber:** Fachbereich Informatik, FH Dortmund (Intranet). **Verfügbarkeit:** Nicht dokumentiert; Veröffentlichungszeitpunkt variabel.

**Risiko:** Mittel: Kein technisches Zugriffsrisiko, da App/Backend keine Hochschul-Zugangsdaten halten. Abhängigkeit von einem manuellen Schritt durch eine verantwortliche FSR-Person; Datei-Format kann sich zwischen Jahren ändern.

**Ersatzoption:** Keine bekannte automatisierte Alternative.

**Status:** Struktur grob erfasst. Grundsatzentscheidung (halbautomatischer Import statt Live-API-Zugriff) getroffen 2026-08-25. Feldgenaue Festlegung erfolgt bewusst erst bei Umsetzung in der zweiten Ausbaustufe.

**Nebenbefund (2026-08-25).** Die Android-Alt-App importiert den Prüfungsplan nicht, sondern verlinkt ihn nur (Schlüssel `examplan`, aktuell `http://hoolycraap.de/fh/pruefungsplan.pdf`, unverschlüsselt). Der geplante Import ist eine echte Neuerung gegenüber dem Stand beider Alt-Apps.

Quelle: `resources/pplan.xlsx`, `resources/pplan(1).xlsx` bis `resources/pplan(4).xlsx`, ausgewertet 2026-08-25

#### Scenario: Neuer Prüfungsplan-Jahrgang hochgeladen
- **WHEN** ein Admin eine neue Prüfungsplan-Excel-Datei hochlädt
- **THEN** ersetzt das Backend den Bestand vollständig, unabhängig von Kopfzeilen-Position und Spaltenzahl des Jahrgangs

</details>

## Übersicht

| ID | System | Status | Risiko | Abhängige Feature-Capabilities |
|---|---|---|---|---|
| INT-001 | FBWS Studiengänge | nur noch über den Abrufdienst (ADR 0022) | mittel | schedule, room-finder |
| INT-002 | FBWS Termine | nur noch über den Abrufdienst (ADR 0022) | mittel | schedule, room-finder |
| INT-003 | News-Feed (hemacode.de) | aktiv, Ablöserisiko | hoch | news |
| INT-004 | Mensa-Speisepläne (hemacode.de) | **abgelöst durch INT-015** (seither weiter durch INT-020) | – | – |
| INT-005 | Push-Benachrichtigungen (Android: UnifiedPush, iOS: FCM) | aktiv | mittel | news, settings |
| INT-006 | HISinOne (Notenübersicht) | offen | offen / hoch am Altverfahren | grades |
| INT-007 | BookStack (FSR-Wiki) | Kernzugriff bestätigt, Berechtigungsmodell offen | mittel | wiki |
| INT-008 | Eigenes Backend | Betreiber geklärt (FSR FB4, Hetzner-VPS), Vorgänger `app.fsrfb4.de` abzulösen | eigener Verantwortungsbereich | canteen-ratings, events, event-volunteers, news, canteen, room-finder, e-key, admin |
| INT-009 | FBWS Raumplan | nur noch über den Abrufdienst (ADR 0022) | mittel | room-finder |
| INT-010 | Fachbereichs-Aktuelles (aktuelles-ni) | geklärt: HTML-Auswertung | mittel | news |
| INT-011 | FSR-Event-Kalender (ICS) | Dienst geklärt (Google Calendar) | gering bis mittel | events |
| INT-012 | Authentik (Identitätsanbieter) | Anbieter entschieden, FH-Federation ausstehend | gering bis mittel | canteen-ratings, e-key, admin |
| ~~INT-013~~ | ~~Prüfungsplan (Intranet-Excel)~~ | entfallen 2026-09-06, ersetzt durch INT-009 | – | – |
| INT-014 | E-Key-Verwaltungstool (Postgres) | zu definieren | mittel bis hoch | e-key |
| INT-015 | Mensa-API des ITMC (TU Dortmund) | **abgelöst durch INT-020** (2026-09-22) | – | – |
| INT-016 | Nachrichten des Fachbereichs Wirtschaft (FB9) | bestätigt, nicht im Umfang | mittel | – |
| INT-017 | HIS-Portal (Semesterticket-Bezug) | Verfahren bekannt, Nutzung ausgeschlossen | hoch | semester-ticket |
| INT-018 | GlitchTip (Fehlertelemetrie) | geplant | gering | – |
| ~~INT-019~~ | ~~FBWS Gruppenkennung zur Matrikelnummer~~ | entfallen 2026-12-22 (ADR 0022) | – | – |
| INT-020 | Mensa-API des FSR (`mensa.fb4.it`) | bestätigt, live erprobt | eigener Verantwortungsbereich | canteen, canteen-ratings |
| INT-021 | FBWS-Web-API (Stundenplan und Räume) | bestätigt, nur aus dem Hochschulnetz | mittel | fetch-service |
