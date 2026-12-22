## MODIFIED Requirements

### Requirement: Ratenbegrenzung kontofreier Lesepfade

Das System muss auch kontofreie Leseanfragen je Quelle und Zeitfenster begrenzen, mit einem Schwellwert, der übliche App-Nutzung — auch die mehrerer Personen hinter einer geteilten Adresse — nicht behindert, und einen abgewiesenen Aufruf mit einem wiederholbaren Fehler beantworten. Die Begrenzung gilt für alle kontofreien Lese-Endpunkte unter `/v1`, zählt getrennt von den Schreibpfaden, ist konfigurierbar (Arbeitswert 3000 Anfragen je 60 s) und antwortet mit `429` im einheitlichen Fehlerformat samt `Retry-After`; protokolliert wird dabei keine Adresse. Herkunft: NEU (vormals API-N-017). Ergänzt am 2026-09-04: Die kontofreien Lese-Endpunkte (Speiseplan, Mensa-Verzeichnisse, News, Events, Raumtermine) waren bislang völlig ungebremst. Da sie ausschließlich aus dem eigenen Zwischenspeicher bedienen, ist eine großzügige Obergrenze je Adresse ausreichend — sie schützt nur gegen fehlerhafte oder bösartige Clients, nicht gegen normale Spitzenlast, die der App-seitige Zwischenspeicher (Capability `data-and-storage`) und die HTTP-Cache-Header ohnehin abfangen.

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

Das System muss erfolgreiche Antworten der kontofreien Lese-Endpunkte mit `ETag` und `Cache-Control: no-cache` versehen, sodass jeder Abruf beim Backend nachfragt und ein unveränderter Inhalt mit `304` ohne Körper beantwortet wird. Der `ETag` entsteht aus dem gesendeten Antwortkörper; gibt eine Antwort als `standAlter.abgerufenAm` nur den Zeitpunkt der Anfrage an, bleibt diese Angabe außer Betracht und der `ETag` ist schwach. Fehlerantworten bleiben unverändert. Herkunft: NEU (vormals API-N-016). Ergänzt am 2026-09-04, als zweite, vom Anwendungscode unabhängige Entlastung neben der Ratenbegrenzung kontofreier Lesepfade. Die betroffenen Lese-Endpunkte erhalten in `openspec/specs/api-contract.yaml` einen `ETag`-Antwortkopf und einen `If-None-Match`-Anfrageparameter — dasselbe Muster, das die Verwaltungs-Endpunkte dort bereits für die Nebenläufigkeitskontrolle nutzen.

#### Scenario: Unveränderter Abruf
- **WHEN** ein Client einen Speiseplan mit gültigem `If-None-Match` erneut abruft und sich der Inhalt nicht geändert hat
- **THEN** antwortet das Backend mit `304` statt der vollen Nutzlast

#### Scenario: Geänderter Inhalt
- **WHEN** sich der Inhalt seit dem mitgesendeten `ETag` geändert hat
- **THEN** antwortet das Backend mit `200`, voller Nutzlast und neuem `ETag`

#### Scenario: Fehlerantwort
- **WHEN** eine Leseanfrage mit einem Fehler beantwortet wird
- **THEN** trägt die Antwort keinen `ETag`

### Requirement: Protokollierung der Client-Version

Das System muss bei jedem Aufruf die Client-Version protokollieren, um die Zugriffshäufigkeit je Schnittstellenversion auszuwerten. Die App sendet im Kopf `X-Client-Version` Plattform, Anzeigeversion und Build an das eigene Backend, nie an Fremddienste. Das Backend protokolliert je Aufruf unter `/v1` Methode, Routenmuster, Status und Client-Version, weder Netzadresse noch Pfad- oder Abfragewerte noch Konto; der Betriebszustand wird nicht protokolliert. Herkunft: NEU (vormals API-F-270).

#### Scenario: Aufruf mit Client-Version
- **WHEN** ein Aufruf beim Backend eingeht
- **THEN** protokolliert das Backend die mitgesendete Client-Version

#### Scenario: Aufruf ohne Client-Version
- **WHEN** ein Aufruf ohne den Kopf eingeht
- **THEN** protokolliert das Backend die Version als `unbekannt` und beantwortet den Aufruf wie bisher

#### Scenario: Unerwartetes Format
- **WHEN** der Kopf nicht dem erwarteten Format entspricht oder länger als 40 Zeichen ist
- **THEN** protokolliert das Backend `ungültig` statt des Inhalts

#### Scenario: Aufruf eines Fremddienstes
- **WHEN** die App ein Fremdsystem unmittelbar anspricht
- **THEN** sendet sie den Kopf nicht
