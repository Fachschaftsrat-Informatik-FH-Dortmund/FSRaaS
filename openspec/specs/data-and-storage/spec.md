## Purpose

Legt fest, welche Datenklassen die App verarbeitet, wo sie liegen, wie lange sie gelten und wie sie gelöscht werden. Gilt geräteweit für alle Features; Feature-Capabilities verweisen hierher statt Regeln zu wiederholen. Vormals `specs/platform/data-and-storage.md` (Präfix `DATA`), migriert nach ADR 0019. Owner: FSR FB4.

## Requirements

### Requirement: Ausschließlich lokale Speicherung des Stundenplans

Das System muss den Stundenplan der Nutzerin ausschließlich lokal auf dem Gerät persistent speichern. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/schedule/viewmodels/schedule_overview_viewmodel.dart:93 (vormals DATA-F-010).

#### Scenario: Stundenplan bearbeiten
- **WHEN** eine Nutzerin ihren Stundenplan bearbeitet
- **THEN** speichert die App die Änderung ausschließlich lokal auf dem Gerät

### Requirement: Herkunft der Terminfarbe

Das System muss je Termin des persönlichen Stundenplans festhalten, ob dessen Farbe von der Nutzerin gewählt oder automatisch vergeben wurde. Die Farbe selbst muss in beiden Fällen gespeichert werden, damit das Abschalten der automatischen Vergabe umkehrbar bleibt. Ein gespeicherter Termin ohne diesen Vermerk gilt als automatisch eingefärbt; das Fehlen des Vermerks darf nicht zum Verwerfen des Eintrags führen. Herkunft: NEU, entschieden 2026-09-09. Bislang wurde beim Anlegen entweder die automatische oder eine neutrale Platzhalterfarbe in den Eintrag geschrieben, ohne die Herkunft zu vermerken. Das Abschalten der Automatik konnte deshalb weder einen bestehenden Plan erfassen noch rückgängig gemacht werden, ohne eigene Farbwahlen zu gefährden (Prüfprotokoll 2026-09-09, Abschnitt 3).

#### Scenario: Eigene Farbwahl wird als solche vermerkt
- **WHEN** die Nutzerin für einen Termin eine Farbe wählt
- **THEN** hält das System neben der Farbe fest, dass sie von der Nutzerin stammt

#### Scenario: Bestand ohne Vermerk
- **WHEN** ein gespeicherter Termin keinen Vermerk zur Herkunft seiner Farbe trägt
- **THEN** behandelt das System ihn als automatisch eingefärbt und behält ihn im Bestand

### Requirement: Kein kommentarloses Löschen bei inkonsistentem Bestand

Falls beim Laden des lokal gespeicherten Stundenplans eine unerwartete oder inkonsistente Datenmenge festgestellt wird, muss das System den Fehler protokollieren und die Nutzerin informieren, statt den Bestand kommentarlos zu löschen. Nicht lesbare Rohdaten — einzelne Einträge oder der ganze Bestand — muss das System vor dem ersten Schreibvorgang gesondert auf dem Gerät sichern; eine vorhandene Sicherung wird ergänzt, nie überschrieben, und hält keine Doppelten. Gelingt die Sicherung nicht, darf das System den Bestand nicht überschreiben. Der Hinweis erscheint in der Wochenansicht, nennt die Zahl der nicht lesbaren Einträge — bei nicht lesbarem Gesamtbestand diesen Umstand —, ist abweisbar und erscheint für dieselben Einträge nicht erneut. Er stellt keine Wiederherstellung in Aussicht. Herkunft: Alt: bewusst verworfen (vormals DATA-F-020). Die Flutter-Alt-App löscht bei einer unerwarteten Eintragsanzahl den gesamten Bestand kommentarlos und legt ihn neu an — Datenverlust ohne Rückfrage, ausdrücklich nicht übernommen.

#### Scenario: Inkonsistenter Stundenplan-Bestand
- **WHEN** beim Laden des lokal gespeicherten Stundenplans eine inkonsistente Datenmenge festgestellt wird
- **THEN** protokolliert das System den Fehler und informiert die Nutzerin, statt den Bestand zu löschen

#### Scenario: Schreiben nach verworfenem Eintrag
- **WHEN** ein Eintrag nicht lesbar ist und die Nutzerin danach den Stundenplan ändert
- **THEN** liegen die nicht lesbaren Rohdaten weiterhin gesichert auf dem Gerät

#### Scenario: Gesamtbestand nicht lesbar
- **WHEN** der gespeicherte Bestand keine Liste von Einträgen ist oder sich nicht lesen lässt
- **THEN** sichert das System ihn vor dem ersten Schreibvorgang und weist darauf hin

#### Scenario: Hinweis abgewiesen
- **WHEN** die Nutzerin den Hinweis mit „Verstanden" abweist
- **THEN** erscheint er für dieselben Einträge nicht wieder

### Requirement: Kein selbsttätiges Entfernen des Stundenplans

Das System darf den persönlichen Stundenplan ausschließlich auf ausdrückliche Auslösung durch die Nutzerin entfernen. Ein selbsttätiges Leeren oder Zurücksetzen — insbesondere bei einem erkannten Semesterwechsel, bei geänderter Endpunktliste, bei einer entfallenen Auswahl oder bei einem unerwarteten Antwortumfang eines Fremdsystems — ist ausgeschlossen. Herkunft: NEU, entschieden 2026-09-08. Ergänzt das Requirement „Kein kommentarloses Löschen bei inkonsistentem Bestand" um den Fall, dass ein erkanntes Ereignis das Entfernen naheliegend erscheinen lässt. Die Flutter-Alt-App löscht bei unerwarteter Eintragsanzahl den gesamten Bestand kommentarlos; mit dem Hinweis bei Semesterwechsel und dem Abgleich der Endpunktliste entstehen zwei weitere Anlässe, an denen dieselbe Versuchung besteht. Beide dürfen anbieten, nie ausführen.

#### Scenario: Semesterwechsel erkannt
- **WHEN** das System einen Semesterwechsel oder eine geänderte Endpunktliste erkennt
- **THEN** weist es darauf hin und bietet das Leeren oder Zurücksetzen an, führt es aber nicht selbsttätig aus

#### Scenario: Gewählter Endpunkt entfallen
- **WHEN** ein von der Nutzerin gewählter Endpunkt in der aktuellen Fremdsystem-Antwort fehlt
- **THEN** bleiben die daraus entstandenen Termine im Plan erhalten, bis die Nutzerin selbst etwas anderes veranlasst

### Requirement: Lokale Speicherung des Semesterticket-Bilds

Das System muss das Bild des Semestertickets lokal auf dem Gerät speichern. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/ticket/viewmodels/ticket_overview_viewmodel.dart:82 (vormals DATA-F-030).

#### Scenario: Ticket-Bild hinterlegen
- **WHEN** eine Nutzerin ein Semesterticket-Bild hinterlegt
- **THEN** speichert die App es lokal auf dem Gerät

### Requirement: Verschlüsselte Ablage des Semesterticket-Bilds

Das System muss das gespeicherte Semesterticket-Bild verschlüsselt ablegen. Herkunft: Alt: bewusst verworfen (vormals DATA-F-040). Beide Alt-Apps legen das Ticket unverschlüsselt ab (Flutter-App im Dokumentenverzeichnis, Android-App sogar im externen, app-fremd zugreifbaren Speicher); für die Neuentwicklung ausgeschlossen.

#### Scenario: Ticket-Bild auf dem Gerät
- **WHEN** das Semesterticket-Bild auf dem Gerät liegt
- **THEN** liegt es verschlüsselt vor

### Requirement: Persistente Schlüssel-Wert-Ablage für Einstellungen

Das System muss Einstellungen lokal auf dem Gerät als persistente Schlüssel-Wert-Ablage speichern. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/core/settings/settings_service.dart:7 (vormals DATA-F-050).

#### Scenario: Einstellung ändern
- **WHEN** eine Nutzerin eine Einstellung ändert
- **THEN** speichert die App sie lokal in der persistenten Schlüssel-Wert-Ablage

### Requirement: Persistente Speicherung angepinnter News

Das System muss angepinnte News-Meldungen lokal auf dem Gerät persistent speichern, bis die Nutzerin sie entpinnt. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/app_constants.dart:32 (vormals DATA-F-060).

#### Scenario: News-Meldung anpinnen
- **WHEN** eine Nutzerin eine News-Meldung anpinnt
- **THEN** bleibt sie lokal gespeichert, bis die Nutzerin sie entpinnt

### Requirement: Lokaler Speiseplan-Zwischenspeicher je Mensa und Tag

Das System muss Speisepläne je Mensa und Tag lokal zwischenspeichern, um wiederholte Netzabrufe zu vermeiden. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/canteen/repositories/meals_repository.dart:9 (vormals DATA-F-070).

#### Scenario: Speiseplan erneut anzeigen
- **WHEN** ein bereits geladener Speiseplan für Mensa und Tag erneut angezeigt wird
- **THEN** bedient die App ihn aus dem lokalen Zwischenspeicher statt aus einem erneuten Netzabruf

### Requirement: Begrenzte Gültigkeitsdauer für News, Raumbelegung und Wiki

Das System muss News-Meldungen, Raumbelegungsdaten und Wiki-Inhalte lokal mit einer je Datenart begrenzten Gültigkeitsdauer zwischenspeichern (siehe Abschnitt „Zwischenspeicher-Regeln“). Herkunft: NEU (vormals DATA-F-080).

#### Scenario: Zwischenspeicher abgelaufen
- **WHEN** die Gültigkeitsdauer des Zwischenspeichers einer dieser Datenarten abläuft
- **THEN** gilt der zwischengespeicherte Stand als veraltet und wird bei nächster Gelegenheit aufgefrischt

### Requirement: Anzeige mit Altershinweis bei abgelaufenem Zwischenspeicher ohne Netz

Solange kein Netzzugriff besteht und der Zwischenspeicher einer Datenart abgelaufen ist, muss das System die zuletzt geladenen Daten mit einem sichtbaren Hinweis auf ihr Alter anzeigen statt einer Leeransicht. Herkunft: NEU (vormals DATA-F-090).

#### Scenario: Kein Netz, Zwischenspeicher abgelaufen
- **WHEN** kein Netzzugriff besteht und der Zwischenspeicher einer Datenart abgelaufen ist
- **THEN** zeigt die App die zuletzt geladenen Daten mit einem sichtbaren Altershinweis, statt eine Leeransicht zu zeigen

### Requirement: Lokale Offline-Warteschlange mit FIFO-Übertragung

Das System muss ausstehende Schreibvorgänge bei fehlendem Netzzugriff in einer lokalen Warteschlange vorhalten und nach Wiederherstellung der Verbindung in Entstehungsreihenfolge übertragen. Herkunft: NEU (vormals DATA-F-100).

#### Scenario: Verbindung wiederhergestellt
- **WHEN** die Netzverbindung nach einer Unterbrechung wiederhergestellt wird
- **THEN** überträgt die App die in der Warteschlange vorgehaltenen Schreibvorgänge in ihrer Entstehungsreihenfolge

### Requirement: Manuelle Entscheidung bei dauerhaft fehlgeschlagenem Schreibvorgang

Falls ein Schreibvorgang in der Offline-Warteschlange auch nach wiederholten Versuchen dauerhaft fehlschlägt, muss das System die Nutzerin informieren und den Vorgang zur manuellen Entscheidung (erneut versuchen oder verwerfen) vorhalten. Herkunft: NEU (vormals DATA-F-110).

#### Scenario: Dauerhafter Fehlschlag
- **WHEN** ein Warteschlangen-Eintrag auch nach der maximalen Anzahl Versuche nicht übertragen werden konnte
- **THEN** informiert die App die Nutzerin und bietet ihr die Wahl zwischen erneutem Versuch und Verwerfen

### Requirement: Zugangsdaten ausschließlich im gesicherten Systemspeicher

Das System muss Zugangsdaten bzw. Sitzungsmerkmale ausschließlich im gesicherten Systemspeicher des Geräts ablegen. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/ods/repositories/ods_repository.dart:9 (vormals DATA-F-120).

#### Scenario: Sitzungsmerkmal speichern
- **WHEN** ein Sitzungsmerkmal nach erfolgreicher Anmeldung entsteht
- **THEN** legt die App es ausschließlich im gesicherten Systemspeicher des Geräts ab

### Requirement: Entfernen des Sitzungsmerkmals bei Abmeldung

Wenn eine aktive Sitzung beendet wird, muss das System das gespeicherte Sitzungsmerkmal aus dem gesicherten Systemspeicher entfernen. Herkunft: NEU (vormals DATA-F-130). Ergänzt um die serverseitige Sitzungsinvalidierung beim Abmelden (Capability `identity-and-moderation`, Requirement „Serverseitige Abmeldung beim Identitätsanbieter“) — das lokale Entfernen allein reicht nicht aus, da ein entwendetes Token sonst serverseitig weiter gültig bliebe.

#### Scenario: Abmelden
- **WHEN** eine Nutzerin sich abmeldet
- **THEN** entfernt die App das gespeicherte Sitzungsmerkmal aus dem gesicherten Systemspeicher

### Requirement: Hinweis auf Neuanlage beim ersten Start

Wenn die App zum ersten Mal gestartet wird, muss das System einen Hinweis anzeigen, dass Stundenplan und Semesterticket neu angelegt werden müssen. Der Hinweis ist abweisbar, erscheint nach der Entscheidung zur Datenschutzerklärung und nie zugleich mit ihr, und nach dem Abweisen nicht erneut. Installationen mit bereits gespeicherter Entscheidung und die Weboberfläche zeigen ihn nicht. Herkunft: NEU (vormals DATA-F-140).

#### Scenario: Erster Start
- **WHEN** die App zum ersten Mal gestartet wird
- **THEN** zeigt sie einen Hinweis, dass Stundenplan und Semesterticket neu angelegt werden müssen

#### Scenario: Hinweis abgewiesen
- **WHEN** die Nutzerin den Hinweis abweist
- **THEN** erscheint er bei späteren Starts nicht mehr

#### Scenario: Bestehende Installation
- **WHEN** die App bereits eine Entscheidung zur Datenschutzerklärung gespeichert hat
- **THEN** zeigt sie den Hinweis nicht

#### Scenario: Nach dem Löschen aller Daten
- **WHEN** die Nutzerin „Alle lokalen Daten löschen" ausgeführt hat
- **THEN** gilt der nächste Start wieder als erster Start

### Requirement: Obergrenze des Gesamtspeicherverbrauchs

Der Gesamtspeicherverbrauch aller Zwischenspeicher sollte eine Obergrenze von 50 MB nicht überschreiten. Herkunft: NEU (vormals DATA-N-150). Genauer Wert gilt als Arbeitsziel, zu validieren anhand realer Wiki- und Ticketbildgrößen im ersten Betrieb.

#### Scenario: Zwischenspeicher nähert sich Obergrenze
- **WHEN** der Gesamtspeicherverbrauch aller Zwischenspeicher die Obergrenze von 50 MB überschreitet
- **THEN** gilt das als Abweichung von diesem Requirement, zu prüfen im laufenden Betrieb

### Requirement: Nutzeraktion „Alle lokalen Daten löschen“

Das System muss eine Nutzeraktion „Alle lokalen Daten löschen“ bereitstellen, die alle Datenklassen aus Abschnitt „Datenklassen“ vom Gerät entfernt. Herkunft: NEU (vormals DATA-F-160). Die App entfernt das Sensibelste zuerst (Semesterticket, Anmeldung), nimmt ab Beginn des Löschens keine Schreibvorgänge mehr an und startet sich danach neu, damit kein im Arbeitsspeicher gehaltener Stand zurückgeschrieben wird. Lässt sich ein Teil nicht löschen, benennt die App ihn und meldet keinen Erfolg (SEC-F-060).

#### Scenario: Aktion auslösen
- **WHEN** eine Nutzerin „Alle lokalen Daten löschen“ auslöst
- **THEN** entfernt die App alle in der Datenklassen-Übersicht gelisteten Datenklassen vom Gerät

#### Scenario: Kein Zurückschreiben
- **WHEN** während oder nach dem Löschen ein noch laufender Vorgang etwas speichern will
- **THEN** wird nichts gespeichert

#### Scenario: Neustart nach Erfolg
- **WHEN** alle Datenklassen entfernt sind
- **THEN** startet die App neu und verhält sich wie beim ersten Start

#### Scenario: Teilweise gescheitert
- **WHEN** sich ein Teil der Daten nicht entfernen lässt
- **THEN** nennt die App diesen Teil, löscht die übrigen trotzdem und bietet Wiederholen und Neustart an

### Requirement: Nutzeraktion „Stundenplan leeren"

Das System muss eine Nutzeraktion bereitstellen, die alle Termine des persönlichen Stundenplans entfernt und die Einrichtung — gewählte Endpunkte und Gruppenkennung — unangetastet lässt. Die Aktion muss vor der Ausführung bestätigt werden und dabei gesondert erfragen, ob die selbst angelegten Termine mitentfernt werden sollen; diese Zusatzfrage ist mit „nein" vorbelegt. Übernommene Prüfungen werden mit entfernt, weil sie sich jederzeit aus dem Prüfungsbestand neu übernehmen lassen. Die Sicherung nicht lesbarer Einträge (Requirement „Kein kommentarloses Löschen bei inkonsistentem Bestand") wird nur entfernt, wenn die Nutzerin auch die eigenen Termine mitentfernt, weil sie eigene Termine enthalten kann; das gilt ebenso für „Stundenplan zurücksetzen". Herkunft: NEU, entschieden 2026-09-08. Der Fall ist das Neuzusammenstellen des Plans innerhalb desselben Semesters. Bislang bot die Capability nur die globale Aktion „Alle lokalen Daten löschen", die auch Semesterticket, Benachrichtigungsregeln und Mensa-Einstellungen entfernt, sowie das Löschen einzelner Termine. Die Vorbelegung auf „nein" folgt daraus, dass selbst angelegte Termine Handarbeit sind und im FBWS nicht stehen: Sie lassen sich nicht wiederbeschaffen, die offiziellen jederzeit.

#### Scenario: Plan leeren, Einrichtung behalten
- **WHEN** die Nutzerin „Stundenplan leeren" auslöst und bestätigt
- **THEN** entfernt das System die offiziellen Termine des Plans und behält gewählte Endpunkte und Gruppenkennung

#### Scenario: Eigene Termine behalten
- **WHEN** die Nutzerin die Aktion bestätigt, ohne der Mitentfernung eigener Termine zuzustimmen
- **THEN** bleiben die selbst angelegten Termine im Plan erhalten

#### Scenario: Eigene Termine mitentfernen
- **WHEN** die Nutzerin der Mitentfernung eigener Termine ausdrücklich zustimmt
- **THEN** entfernt das System auch diese

#### Scenario: Prüfungen mitentfernen
- **WHEN** die Nutzerin „Stundenplan leeren" bestätigt, ohne der Mitentfernung eigener Termine zuzustimmen
- **THEN** entfernt das System auch die übernommenen Prüfungen

#### Scenario: Sicherung bei behaltenen eigenen Terminen
- **WHEN** die Nutzerin den Plan leert, ohne der Mitentfernung eigener Termine zuzustimmen
- **THEN** bleibt die Sicherung nicht lesbarer Einträge erhalten

#### Scenario: Sicherung bei mitentfernten eigenen Terminen
- **WHEN** die Nutzerin der Mitentfernung eigener Termine zustimmt
- **THEN** entfernt das System auch die Sicherung

### Requirement: Nutzeraktion „Stundenplan zurücksetzen"

Das System muss eine Nutzeraktion bereitstellen, die zusätzlich zu allen Terminen auch die Einrichtung des Stundenplans entfernt — gewählte Endpunkte und Gruppenkennung — und die App damit in den Zustand vor der ersten Einrichtung zurückversetzt. Die Aktion muss vor der Ausführung bestätigt werden und dabei gesondert erfragen, ob die selbst angelegten Termine mitentfernt werden sollen; diese Zusatzfrage ist mit „nein" vorbelegt. Herkunft: NEU, entschieden 2026-09-08. Der Fall ist das Semesterende. Sie ist von „Stundenplan leeren" getrennt, weil beide Fälle verschiedene Absichten haben: neu zusammenstellen gegenüber von vorn beginnen.

#### Scenario: Zurücksetzen
- **WHEN** die Nutzerin „Stundenplan zurücksetzen" auslöst und bestätigt
- **THEN** entfernt das System Termine, gewählte Endpunkte und Gruppenkennung, und der Stundenplan zeigt den Zustand vor der ersten Einrichtung

#### Scenario: Andere Bereiche unberührt
- **WHEN** die Nutzerin den Stundenplan zurücksetzt
- **THEN** bleiben Daten anderer Bereiche — Semesterticket, Benachrichtigungsregeln, Mensa-Einstellungen — unverändert erhalten

### Requirement: Ablage ausschließlich im App-eigenen Speicherbereich

Das System muss alle lokalen Daten aus Abschnitt „Datenklassen“ ausschließlich im App-eigenen Speicherbereich ablegen, sodass eine Deinstallation sie vollständig entfernt. Herkunft: NEU (vormals DATA-F-170).

#### Scenario: Deinstallation
- **WHEN** die App deinstalliert wird
- **THEN** entfernt das Betriebssystem alle lokalen Daten vollständig, weil keine davon außerhalb des App-eigenen Speicherbereichs liegt

### Requirement: Ausschließlich lokale Speicherung der News-Benachrichtigungsregeln

Das System muss die Benachrichtigungsregeln für News (Positiv- und Sperrliste) ausschließlich lokal auf dem Gerät speichern und nicht an das Backend oder Dritte übertragen. Herkunft: NEU (vormals DATA-F-180). Verankert die entsprechende Anforderung der Capability `news` auf Datenhaltungsebene. Die Auswertung der Regeln geschieht geräteseitig auf zugestellten Meldungs-Metadaten (analog zum lokalen Prüfungsplan-Abgleich, Capability `schedule`); das Backend kennt weder die Regeln noch, welche Meldung bei einer einzelnen Nutzerin eine Benachrichtigung ausgelöst hat.

#### Scenario: Regel anlegen
- **WHEN** eine Nutzerin eine Benachrichtigungsregel für News anlegt
- **THEN** speichert die App sie ausschließlich lokal und überträgt sie nicht an das Backend oder Dritte

### Requirement: Altershinweis bei veralteten Daten der Mensa-Schnittstelle

Falls das Backend zu Mensa-Daten einen Stand meldet, der älter ist als die für diese Datenart festgelegte Gültigkeitsdauer, muss das System die Daten mit einem sichtbaren Hinweis auf ihr Alter anzeigen — auch dann, wenn Netzzugriff besteht. Herkunft: Recherche: mensa.fb4.it, Feld `updated` sowie `GET /health`, 2026-09-22. Die Mensa-Schnittstelle lädt erst auf Anfrage; bei einer Messung am 2026-09-22 waren ihre Speisepläne 6,7 Tage alt, während ihr Zustandsendpunkt weiterhin `ok` meldete, weil dieser nur fehlgeschlagene Abrufe kennt, nicht Überalterung. Ohne diesen Hinweis wäre ein veralteter Speiseplan für die Nutzerin nicht von einem aktuellen zu unterscheiden, da der bestehende Altershinweis allein an den gerätelokalen Zwischenspeicher und an fehlenden Netzzugriff gebunden ist.

#### Scenario: Quelle meldet veralteten Stand
- **WHEN** Netzzugriff besteht und das Backend zu den Mensa-Daten einen Stand meldet, der älter ist als deren festgelegte Gültigkeitsdauer
- **THEN** zeigt das System die Daten mit einem sichtbaren Hinweis auf ihr Alter an

#### Scenario: Quelle meldet aktuellen Stand
- **WHEN** das Backend zu den Mensa-Daten einen Stand innerhalb der festgelegten Gültigkeitsdauer meldet
- **THEN** zeigt das System die Daten ohne Altershinweis an

### Requirement: Status der Offline-Warteschlange einsehbar

Solange die Offline-Warteschlange Einträge enthält, muss das System der Nutzerin anzeigen, welche Schreibvorgänge auf ihre Übertragung warten und welche dauerhaft fehlgeschlagen sind. Herkunft: NEU, Change `besetzt-meldungen`, 2026-11-26. Hebt die Vorgabe „Sichtbarkeit" aus dem Abschnitt „Offline-Warteschlange für Schreibvorgänge" in ein prüfbares Requirement; zuvor stand sie nur in der Erläuterung.

#### Scenario: Wartender Eintrag ohne Netz
- **WHEN** ein Schreibvorgang ohne Netzverbindung eingereiht wurde
- **THEN** zeigt das System ihn als wartend an, bis er übertragen ist

#### Scenario: Eintrag älter als die Verfallsfrist
- **WHEN** ein Eintrag der Warteschlange älter als 7 Tage ist
- **THEN** entfernt das System ihn aus der Warteschlange und protokolliert den Verfall, statt ihn weiter anzuzeigen

## Datenklassen

| Datenklasse | Speicherort | Verschlüsselung | Lebensdauer | Löschweg | Personenbezogen |
|---|---|---|---|---|---|
| Stundenplan der Nutzerin | lokal, Gerät | nein | dauerhaft, bis manuell geändert | Bearbeitung im Stundenplan; „Alle lokalen Daten löschen“ | ja (Kursauswahl, optionale Gruppenkennung) |
| Letzte Übertragung in den Gerätekalender (Kalendername, Zeitpunkt; je Eintrag Kennung, Titel, Ort und Beginn) | lokal, Gerät | nein | bis zur nächsten Übertragung | nächste Übertragung; „Alle lokalen Daten löschen“. Die übertragenen Einträge selbst liegen im Kalender des Geräts und bleiben dort | ja (Kursauswahl) |
| Matrikelnummer (Ermittlung der Gruppenkennung) | lokal, Gerät | nein | dauerhaft, bis geändert oder entfernt | Eingabe entfernen; „Alle lokalen Daten löschen“ | ja (Matrikelnummer); ausschließlich geräteseitig, geht an kein anderes Ziel als das Hochschulsystem zur Gruppenermittlung, insbesondere nicht an das eigene Backend |
| Semesterticket-Bild | lokal, Gerät | ja, verpflichtend | dauerhaft, bis neues Ticket hinterlegt oder gelöscht | „Ticket löschen“; „Alle lokalen Daten löschen“ | ja (Fahrausweis) |
| Einstellungen | lokal, Gerät | nein | dauerhaft | „Alle lokalen Daten löschen“; Deinstallation | überwiegend nein |
| Angepinnte News | lokal, Gerät | nein | dauerhaft, bis entpinnt | manuell entpinnen; „Alle lokalen Daten löschen“ | nein |
| Benachrichtigungsregeln für News (Positiv-/Sperrliste) | lokal, Gerät | nein | dauerhaft, bis geändert | Regel entfernen; „Alle lokalen Daten löschen“ | ja (Regelinhalte können auf Interessen oder belegte Fächer hindeuten); ausschließlich geräteseitig, keine Übermittlung |
| Zwischengespeicherte Fremddaten (Speisepläne, News, Raumbelegung, Wiki-Inhalte) | lokal, Gerät | nein | begrenzt, siehe Abschnitt „Zwischenspeicher-Regeln“ | automatischer Ablauf; „Alle lokalen Daten löschen“ | nein |
| Lieblingsgerichte (abgeleitet aus den eigenen Höchstbewertungen) | lokal, Gerät — abgeleitet aus serverseitigen Bewertungen | nein | dauerhaft, bis die zugrunde liegende Bewertung geändert oder gelöscht wird | eigene Bewertung herabsetzen oder löschen (Capability `canteen-ratings`); „Alle lokalen Daten löschen“ | ja (Ernährungsvorlieben); seit 2026-09-04 nicht mehr rein gerätelokal, da die Höchstbewertung serverseitig liegt, siehe Capability `canteen` |
| Gerätelokale Spiegelung der eigenen Bewertungen (je Gericht die letzte: Gerichtsschlüssel, Stufe, Kennung, Zeitpunkt) | lokal, Gerät | nein | bis Abmeldung oder nächster Abgleich | Abmeldung; „Alle lokalen Daten löschen“ | ja (Ernährungsvorlieben), siehe Capability `canteen-ratings` |
| Unverträglichkeiten-Filter (Mensaplan) | lokal, Gerät | nein | dauerhaft, bis geändert | Kennzeichnung entfernen; „Alle lokalen Daten löschen“ | ja, besondere Kategorie nach Art. 9 DSGVO (Gesundheitsangabe); ausschließlich geräteseitig, keine Übermittlung, siehe Capability `canteen` |
| Lebensstil-/Ausschluss-Vorgabe (Mensaplan) | lokal, Gerät | nein | dauerhaft, bis geändert | Kennzeichnung entfernen; „Alle lokalen Daten löschen“ | ja (Ernährungsvorlieben), keine besondere Kategorie; ausschließlich geräteseitig, keine Übermittlung, siehe Capability `canteen` |
| Preisfilter-Höchstpreis (Mensaplan) | lokal, Gerät | nein | dauerhaft, bis geändert | Höchstpreis auf „Kein Limit“ senken; „Alle lokalen Daten löschen“ | nein (reine Anzeigeeinstellung); ausschließlich geräteseitig, keine Übermittlung, siehe Capability `canteen` |
| Sortier-/Gruppierpresets (Mensaplan), vordefiniert + eigene, aktives Preset | lokal, Gerät | nein | dauerhaft, bis geändert/gelöscht | eigenes Preset löschen; „Alle lokalen Daten löschen“ | nein (reine Anzeigeeinstellung); ausschließlich geräteseitig, siehe Capability `canteen` |
| Gerichtsfotos (hochgeladen) | serverseitig, Ablagebereich des Backends | nein (öffentlich sichtbarer Inhalt); Metadaten vor Übertragung entfernt | dauerhaft, bis Löschung durch die hochladende Person, Moderation oder Kontolöschung | eigenes Foto löschen; Moderationsentscheidung; Kontolöschung, siehe Capability `canteen-photos` | ja (Beitrag ist einem Konto zugeordnet), siehe Capability `canteen-photos` |
| Prüfungsauswahl und Wahlpflicht-Planungsauswahl | lokal, Gerät | nein | dauerhaft, bis geändert | Bearbeitung im Stundenplan; „Alle lokalen Daten löschen“ | ja (Studienverlauf) |
| Ferngepflegte Stammdaten (Mensen, Räume, Links, Semestertermine) | lokal, Gerät | nein | bis zur nächsten Aktualisierung; Ausgangsbestand aus dem Anwendungspaket als Rückfall | automatischer Ersatz bei Aktualisierung; „Alle lokalen Daten löschen“ | nein |
| Offline-Warteschlange (Bewertungen, Helfer-Anmeldungen, Besetzt-Meldungen, E-Key-Schreibvorgänge) | lokal, Gerät | nein, außer personenbezogene Helfer- und E-Key-Angaben: ja | bis Übertragung oder Verfall, siehe Abschnitt „Offline-Warteschlange für Schreibvorgänge“ | automatisch nach Übertragung; Verfall; „Alle lokalen Daten löschen“ | ja bei Helfer-Anmeldungen und E-Key-Verknüpfung |
| Zugangsdaten bzw. Sitzungsmerkmal | lokal, Gerät, gesicherter Systemspeicher | ja, verpflichtend | bis Abmeldung oder Sitzungsablauf | Abmeldung; „Alle lokalen Daten löschen“ | ja |

## Verhalten der Alt-App

Grundlage ist überwiegend die Flutter/iOS-Alt-App. Ergänzung 2026-08-25/26: Der Android-Quellcode liegt inzwischen ebenfalls vor (`alte apps/android-fb4/`, siehe `specs/product/legacy-inventory.md` Abschnitt 4); die folgende Tabelle nennt dort, wo der Android-Befund die Bewertung bestätigt oder ergänzt.

| Bereich | Quelle | Befund | Bewertung |
|---|---|---|---|
| Stundenplan | `alte apps/fb4_app-main/fb4_app-main/lib/areas/schedule/viewmodels/schedule_overview_viewmodel.dart:93-152` | Lokale Datenbank über fünf Einträge, Schlüsselmuster `schedule-<Wochentag>`; je Wochentag eine Abbildung von Hashwert auf Termin (Zeile 105-121, 154-167) | Lokale Haltung übernehmenswert. Bei einer unerwarteten Eintragsanzahl (Zeile 136-147) wird der gesamte Bestand kommentarlos gelöscht und neu angelegt — Datenverlust ohne Rückfrage, nicht übernehmenswert |
| Einstellungen | `alte apps/fb4_app-main/fb4_app-main/lib/app_constants.dart:19-35`, `.../lib/core/settings/settings_service.dart:7-42` | Einfache Schlüssel-Wert-Ablage über `SharedPreferences`, acht fachliche Schlüssel (siehe Tabelle unten) | Fachliche Bedeutung der Schlüssel übernehmenswert; konkretes Speicherformat ist Sache der Neuentwicklung |
| Semesterticket | `alte apps/fb4_app-main/fb4_app-main/lib/areas/ticket/viewmodels/ticket_overview_viewmodel.dart:22-95` | Bilddatei `semester_ticket.dat` im Dokumentenverzeichnis der App, unverschlüsselt per `File.writeAsBytes` abgelegt | Lokale Bildhaltung übernehmenswert; unverschlüsselte Ablage eines Fahrausweises nicht übernehmenswert, siehe Capability `security-and-privacy` |
| Semesterticket (Android) | `alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/util/TicketUtil.java`, dokumentiert als N-003 in `specs/product/legacy-inventory.md` | Ticket-PDF liegt unverschlüsselt im externen, app-fremd zugreifbaren App-Verzeichnis — ein weitergehender Mangel als bei der Flutter-App | Bestätigt und verschärft den bereits über die Flutter-App begründeten Befund; ändert nichts am Requirement „Verschlüsselte Ablage des Semesterticket-Bilds“, macht es aber dringlicher |
| Zugangsdaten Notenportal (ODS) | `alte apps/fb4_app-main/fb4_app-main/lib/areas/ods/viewmodels/login_page_viewmodel.dart:34-39`, `.../lib/areas/ods/repositories/ods_repository.dart:14-19` | Zugangsdaten liegen im verschlüsselten Systemspeicher (`FlutterSecureStorage`), aber im Klartext und werden bei jedem Tokenablauf erneut an den Server gesendet | Für die Neuentwicklung ausgeschlossen — siehe Capability `identity-and-moderation`, Capability `security-and-privacy` |
| Zugangsdaten Hochschulportal (Android) | `alte apps/android-fb4/FB4/fB4/src/main/java/de/fsrfb4/fb4/util/UserCredentialsHelper.java`, `util/Cryptography.java`, dokumentiert in Capability `integrations` (INT-017) | Analoges Muster für den (ausgeschlossenen) automatischen Ticket-Bezug: Android-Keystore-verschlüsselt, aber reversibel und bei jedem Sitzungsablauf erneut versandt | Bestätigt dasselbe Altmuster für einen zweiten Zweck (Ticket statt Noten); dieselbe Ausschlussentscheidung gilt, siehe Capability `semester-ticket` |

Fachliche Bedeutung der acht Einstellungsschlüssel aus `app_constants.dart`, für Capability `settings` zu übernehmen:

| Schlüssel (Alt-App) | Fachliche Bedeutung |
|---|---|
| `goToCurrentDayInSchedule` | Beim Öffnen des Stundenplans automatisch zum aktuellen Wochentag springen |
| `increaseDisplayBrightnessInTicketView` | Bildschirmhelligkeit in der Ticketansicht erhöhen |
| `notificationOnNews` | Push-Benachrichtigungen bei neuen News aktiviert |
| `settingsEnabledCanteenIds` | Auswahl der angezeigten Mensen |
| `pinnedNewsItems` | Vom Nutzer angepinnte News-Meldungen |
| `privacyPolicyAccepted` | Zustimmung zur Datenschutzerklärung erteilt |
| `privacyPolicyAcceptedVersion` | Version der zuletzt akzeptierten Datenschutzerklärung |
| `quickActionTicket` | Betriebssystem-Schnellzugriff auf die Ticketansicht |

## Zwischenspeicher-Regeln

| Datenart | Gültigkeitsdauer | Quelle der Regel |
|---|---|---|
| Speisepläne | bis Tagesende, mit manueller Aktualisierung durch Herunterziehen (Capability `canteen`, Capability `ux-and-theming`) | Mensa-Feed, Cache-Regel-Vorschlag |
| Öffnungszeiten, Gerichtskategorien, Zusatzstoffverzeichnis | ein Tag | Mensa-Feed, ändern sich selten |
| News | 15 Minuten | News-Quellen, Cache-Regel-Vorschlag |
| Raumtermine | 15 Minuten | Hochschulsystem über eigenes Backend, gekoppelt an das Abrufintervall des Backends |
| Ferngepflegte Stammdaten (Mensen, Räume, Links, Semestertermine) | ein Tag, mit Ausgangsbestand aus dem Anwendungspaket als Rückfall | Capability `backend-and-api` |
| Events | ein Tag | ICS-Kalender über eigenes Backend |
| E-Key-Status | 15 Minuten | E-Key-Verwaltungstool über eigenes Backend |
| Wiki-Inhalte | ein Tag, mit manueller Aktualisierung | BookStack, Cache-Regel-Vorschlag, unter Vorbehalt der Spike-Verifikation |

Solange kein Netzzugriff besteht und der Zwischenspeicher einer Datenart abgelaufen ist, zeigt die App die zuletzt geladenen Daten mit einem sichtbaren Hinweis auf ihr Alter statt einer Leeransicht. Obergrenze für den gesamten Zwischenspeicher: 50 MB je Gerät (Arbeitsziel, siehe Abschnitt „Offene Fragen“).

## Offline-Warteschlange für Schreibvorgänge

Betrifft Mensa-Bewertungen, Helfer-Anmeldungen, Besetzt-Meldungen der Raumsuche und die E-Key-Schreibvorgänge Verloren-Melden und semesterweise Bestätigen. Ausdrücklich nicht betroffen sind Verwaltungs- und Moderationshandlungen, die Kontolöschung sowie die E-Key-Verknüpfung (kann zwischenzeitlich bereits mit einem anderen Konto verknüpft worden sein, siehe Capability `architecture`, Erläuterung zum Requirement „Ablehnung bei zustandsabhängigen Schreibvorgängen“) — sie hängen von einem serverseitigen Zustand ab, der sich bis zur Übertragung ändern kann, und werden bei fehlender Verbindung abgelehnt statt eingereiht. Reihenfolge: Übertragung in Entstehungsreihenfolge (FIFO). Wiederholversuche: mit steigendem Abstand (Backoff), Obergrenze zu bestätigen im Zuge der Capability `backend-and-api`. Verfallsfrist: ein Eintrag, der auch nach der maximalen Anzahl Versuche nicht übertragen werden konnte, verfällt nach 7 Tagen (vorgeschlagen, zu bestätigen) und wird der Nutzerin zur manuellen Entscheidung vorgelegt. Sichtbarkeit: die Warteschlange und ihr Status sind für die Nutzerin einsehbar, nicht nur im Hintergrund. Wiederholungen dürfen keine doppelten Wirkungen erzeugen — die Idempotenz von Schreibvorgängen ist Anforderung der Capability `backend-and-api`, nicht dieser Capability.

## Migration

Es gibt keine Datenübernahme aus den Alt-Apps. Gründe: andere Plattform (Flutter/iOS bzw. natives Android ohne Quellcode → React Native), andere Speicherformate (`JsonStore`/`SharedPreferences`/Dateisystem vs. die Persistenzschicht der Neuentwicklung) und ein geringer Nutzen gegenüber dem Aufwand einer Übernahme für zwei technisch getrennte Alt-Bestände, von denen einer nicht einmal im Quellcode vorliegt.

## Löschkonzept

„Alle lokalen Daten löschen“ ist eine Nutzeraktion, die sämtliche in der Datenklassen-Übersicht gelisteten Datenklassen vom Gerät entfernt. Daneben stehen zwei engere Nutzeraktionen allein für den Stundenplan: „Stundenplan leeren“ entfernt dessen Termine und behält die Einrichtung, „Stundenplan zurücksetzen“ entfernt zusätzlich gewählte Endpunkte und Gruppenkennung. Beide lassen Daten anderer Bereiche unberührt und fragen gesondert, ob die selbst angelegten Termine mitentfernt werden sollen. Bei Deinstallation entfernt das Betriebssystem alle App-eigenen Daten automatisch, sofern die App keine Daten außerhalb ihres eigenen Speicherbereichs ablegt. Löschung serverseitig gespeicherter personenbezogener Daten (Konto, Bewertungen, Helfer-Anmeldungen) ist Sache der Capability `identity-and-moderation`, nicht dieser Capability.

## Offene Fragen

- Genauer Wert der Obergrenze des Gesamtspeicherverbrauchs (50 MB) gilt als Arbeitsziel, zu validieren anhand realer Wiki- und Ticketbildgrößen im ersten Betrieb; Anpassung nach dieser Validierung bleibt möglich, ohne dass das Requirement selbst entfällt.
- Gültigkeitsdauer der Raumbelegung im Gerätecache: gekoppelt an das vorgeschlagene Aggregationsintervall des eigenen Backends von 15 Minuten (Capability `room-finder`) — Vorschlag ebenfalls 15 Minuten, zu bestätigen sobald der Backend-Betrieb steht.
- Obergrenze und Backoff-Parameter der Offline-Warteschlange: 7 Tage Verfallsfrist gilt als Arbeitsziel, zu validieren im ersten Betrieb.
