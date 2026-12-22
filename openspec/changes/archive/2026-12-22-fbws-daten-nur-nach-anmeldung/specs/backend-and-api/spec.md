## ADDED Requirements

### Requirement: Zugriff auf Stundenplan- und Raumdaten nur für Berechtigte

Das System muss Stundenplan- und Raumdaten ausschließlich an Personen mit der Berechtigung „FB4-Angehörige" ausliefern. Das betrifft Studiengänge, Prüfungsbestand samt Änderungszeitpunkt, Raumübersicht, Raumbelegung, Raumplan-Termine, die gepflegte Raumliste, Laufwege sowie das Senden und Zurückziehen von Besetzt-Meldungen. Fehlt die Anmeldung, muss es mit 401 antworten, fehlt die Berechtigung, mit 403 und dem Code `nicht_berechtigt`; keine der beiden Antworten darf Daten enthalten. Herkunft: NEU, Change `fbws-daten-nur-nach-anmeldung`, 2026-12-22 (ADR 0022).

#### Scenario: Abruf ohne Anmeldung
- **WHEN** ein geschützter Endpunkt ohne gültiges Zugriffstoken abgerufen wird
- **THEN** antwortet das Backend mit 401 und ohne Daten

#### Scenario: Angemeldet ohne Berechtigung
- **WHEN** ein angemeldetes Konto ohne die Berechtigung einen geschützten Endpunkt abruft
- **THEN** antwortet das Backend mit 403 und dem Code `nicht_berechtigt`

#### Scenario: Raumliste nicht in den öffentlichen Stammdaten
- **WHEN** die öffentlichen Stammdaten ohne Anmeldung abgerufen werden
- **THEN** enthalten sie Mensen, Links, Semestertermine und Ticket-Bildausschnitt, aber keine Raumliste

#### Scenario: Ungeschützte Bereiche
- **WHEN** Speiseplan, News oder öffentliche Stammdaten ohne Anmeldung abgerufen werden
- **THEN** liefert das Backend sie weiterhin aus

### Requirement: Auslieferung der Laufwege an Berechtigte

Das System muss der App die gepflegten Laufwege für Berechtigte ausliefern. Die Laufwege enthalten ausschließlich Raumkennungen und Fußweg-Minuten, keinen Personenbezug. Herkunft: NEU, Change `fbws-daten-nur-nach-anmeldung`, 2026-12-22 (ADR 0022). Ersetzt das Requirement „Kontofreie Auslieferung der Laufwege".

#### Scenario: Abruf durch Berechtigte
- **WHEN** eine berechtigte Person die Laufwege abruft
- **THEN** liefert das Backend alle gepflegten Einträge mit beiden Raumkennungen und dem Gewicht

#### Scenario: Keine Laufwege gepflegt
- **WHEN** noch kein Laufweg gepflegt ist
- **THEN** antwortet das Backend mit einer leeren Liste, nicht mit einem Fehler

## MODIFIED Requirements

### Requirement: Ratenbegrenzung kontofreier Schreibpfade

Das System muss die Anzahl eingehender kontofreier Schreibanfragen je Quelle und Zeitfenster begrenzen und eine abgewiesene Anfrage mit dem Status 429 und einer Angabe beantworten, wann ein erneuter Versuch möglich ist. Quelle ist die Netzadresse der Anfrage (bei IPv6 ihr /64-Präfix); das Backend zählt sie ausschließlich flüchtig im Arbeitsspeicher und speichert sie weder zur Meldung noch in einem eigenen Bestand. Herkunft: NEU (vormals API-N-015); Quelle und Antwort festgelegt im Change `besetzt-meldungen`, 2026-11-26. Betroffen sind insbesondere Helfer-Anmeldungen, die kein Konto im Sinne einer Identität kennen. Besetzt-Meldungen setzen seit ADR 0022 eine Anmeldung voraus, werden aber weiterhin je Netzadresse begrenzt, damit kein Zähler je Konto entsteht. Der Schwellwert ist konfigurierbar und so großzügig gewählt, dass mehrere Personen hinter einer gemeinsamen Adresse des Hochschulnetzes nicht behindert werden.

#### Scenario: Zu viele Besetzt-Meldungen von einer Quelle
- **WHEN** dieselbe Anfragequelle innerhalb eines Zeitfensters mehr Besetzt-Meldungen sendet als erlaubt
- **THEN** weist das Backend weitere Anfragen dieser Quelle für den Rest des Zeitfensters ab

#### Scenario: Antwort bei greifender Begrenzung
- **WHEN** das Backend eine kontofreie Schreibanfrage wegen der Ratenbegrenzung abweist
- **THEN** antwortet es mit 429 im einheitlichen Fehlerformat und dem Kopf `Retry-After`

#### Scenario: Quelle wird nicht gespeichert
- **WHEN** eine kontofreie Schreibanfrage angenommen wird
- **THEN** enthält der gespeicherte Datensatz keine Netzadresse und keine andere Kennung der Quelle

### Requirement: Ratenbegrenzung kontofreier Lesepfade

Das System muss auch kontofreie Leseanfragen je Quelle und Zeitfenster begrenzen, mit einem Schwellwert, der übliche App-Nutzung — auch die mehrerer Personen hinter einer geteilten Adresse — nicht behindert, und einen abgewiesenen Aufruf mit einem wiederholbaren Fehler beantworten. Die Begrenzung gilt für alle kontofreien Lese-Endpunkte unter `/v1` und in gleicher Weise für die nur Berechtigten zugänglichen Stundenplan- und Raumdaten, zählt getrennt von den Schreibpfaden, ist konfigurierbar (Arbeitswert 3000 Anfragen je 60 s) und antwortet mit `429` im einheitlichen Fehlerformat samt `Retry-After`; protokolliert wird dabei keine Adresse. Herkunft: NEU (vormals API-N-017). Ergänzt am 2026-09-04: Die kontofreien Lese-Endpunkte (Speiseplan, Mensa-Verzeichnisse, News, Events, Raumtermine) waren bislang völlig ungebremst. Da sie ausschließlich aus dem eigenen Zwischenspeicher bedienen, ist eine großzügige Obergrenze je Adresse ausreichend — sie schützt nur gegen fehlerhafte oder bösartige Clients, nicht gegen normale Spitzenlast, die der App-seitige Zwischenspeicher (Capability `data-and-storage`) und die HTTP-Cache-Header ohnehin abfangen.

#### Scenario: Übermäßige Leseanfragen von einer Adresse
- **WHEN** eine Adresse innerhalb eines Zeitfensters die großzügige Obergrenze kontofreier Leseanfragen überschreitet
- **THEN** weist das Backend weitere Anfragen mit einem wiederholbaren Fehler ab, der die Wartezeit des Lesefensters nennt

#### Scenario: Schreibpfade zählen getrennt
- **WHEN** die Obergrenze der Lesepfade ausgeschöpft ist
- **THEN** nimmt das Backend Schreibanfragen derselben Adresse weiter nach deren eigener Begrenzung an

#### Scenario: Betriebszustand und Verwaltung
- **WHEN** der Betriebszustand oder ein angemeldeter Verwaltungs-Endpunkt abgerufen wird
- **THEN** greift die Begrenzung der Lesepfade nicht

### Requirement: HTTP-Cache-Header für zwischengespeicherte Leseantworten

Das System muss erfolgreiche Antworten der kontofreien Lese-Endpunkte mit `ETag` und `Cache-Control: no-cache` versehen, sodass jeder Abruf beim Backend nachfragt und ein unveränderter Inhalt mit `304` ohne Körper beantwortet wird. Der `ETag` entsteht aus dem gesendeten Antwortkörper; gibt eine Antwort als `standAlter.abgerufenAm` nur den Zeitpunkt der Anfrage an, bleibt diese Angabe außer Betracht und der `ETag` ist schwach. Für die nur Berechtigten zugänglichen Lese-Endpunkte gilt dasselbe mit `Cache-Control: private, no-cache`, damit kein gemeinsamer Zwischenspeicher sie weitergibt. Fehlerantworten bleiben unverändert. Herkunft: NEU (vormals API-N-016). Ergänzt am 2026-09-04, als zweite, vom Anwendungscode unabhängige Entlastung neben der Ratenbegrenzung kontofreier Lesepfade. Die betroffenen Lese-Endpunkte erhalten in `openspec/specs/api-contract.yaml` einen `ETag`-Antwortkopf und einen `If-None-Match`-Anfrageparameter — dasselbe Muster, das die Verwaltungs-Endpunkte dort bereits für die Nebenläufigkeitskontrolle nutzen.

#### Scenario: Unveränderter Abruf
- **WHEN** ein Client einen Speiseplan mit gültigem `If-None-Match` erneut abruft und sich der Inhalt nicht geändert hat
- **THEN** antwortet das Backend mit `304` statt der vollen Nutzlast

#### Scenario: Geänderter Inhalt
- **WHEN** sich der Inhalt seit dem mitgesendeten `ETag` geändert hat
- **THEN** antwortet das Backend mit `200`, voller Nutzlast und neuem `ETag`

#### Scenario: Fehlerantwort
- **WHEN** eine Leseanfrage mit einem Fehler beantwortet wird
- **THEN** trägt die Antwort keinen `ETag`

#### Scenario: Geschützte Antwort
- **WHEN** eine berechtigte Person die Raumübersicht abruft
- **THEN** trägt die Antwort `Cache-Control: private, no-cache` und einen `ETag`

### Requirement: Abruf des Prüfungsbestands

Das System muss den abgeleiteten Prüfungsbestand über einen Abruf-Endpunkt für Berechtigte bereitstellen, ohne Kenntnis darüber, welche Prüfungen eine einzelne Nutzerin ausgewählt hat. Herkunft: NEU, entschieden 2026-09-06; Verhalten vor dem ersten Abruf festgelegt im Change `pruefungsbestand-aus-raumplan`, 2026-11-26.

Liegt noch kein erfolgreich abgeleiteter Bestand vor, antwortet das System mit einem Fehler im einheitlichen Fehlerformat statt mit einer leeren Liste — eine leere Liste ließe sich von „derzeit keine Prüfung im Raumplan" nicht unterscheiden (SEC-F-060). Mit jeder Antwort liefert es das Alter des Bestands und ob der letzte Abruf gelang.

#### Scenario: Prüfungsbestand abrufen
- **WHEN** eine berechtigte Person den Prüfungsbestand abruft
- **THEN** liefert das Backend die abgeleiteten Prüfungstermine aus, zusammen mit dem Alter des Bestands und dem Unvollständigkeitshinweis

#### Scenario: Noch kein Prüfungsbestand
- **WHEN** die App den Prüfungsbestand abruft, bevor ein Abruf erfolgreich war
- **THEN** antwortet das Backend mit einem Fehler im einheitlichen Fehlerformat, nicht mit einer leeren Liste

## REMOVED Requirements

### Requirement: Kontofreie Auslieferung der Laufwege

**Reason**: Laufwege nennen Räume der Hochschule und gehören zu den Raumdaten, die nur Berechtigten zugänglich sind (ADR 0022).

**Migration**: Requirement „Auslieferung der Laufwege an Berechtigte".
