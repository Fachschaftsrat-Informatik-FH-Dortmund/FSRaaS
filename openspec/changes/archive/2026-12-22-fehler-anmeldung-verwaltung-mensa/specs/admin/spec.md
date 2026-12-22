## MODIFIED Requirements

### Requirement: Meldungsredaktion für FSR-News

Das System muss der Rolle FSR-Redaktion das Anlegen, Bearbeiten, Veröffentlichen und Zurückziehen von Meldungen der Klassifizierung „FSR-News" ermöglichen. Eine Meldung befindet sich dabei in genau einem der Zustände Entwurf, veröffentlicht oder zurückgezogen. Ein Entwurf erscheint nicht in der Meldungsliste der App. Die Bearbeitung einer veröffentlichten Meldung wird mit dem Speichern in der App sichtbar; ihr Veröffentlichungszeitpunkt bleibt dabei unverändert. Eine zurückgezogene Meldung kann erneut veröffentlicht werden und erhält dann den Zeitpunkt der erneuten Veröffentlichung. Titel und Text sind Pflichtangaben; eine Meldung mit leerem Titel oder leerem Text wird abgewiesen. Gelingt beim Veröffentlichen das Speichern und scheitert das Veröffentlichen, muss das System den gespeicherten Stand übernehmen und anzeigen, dass gespeichert, aber nicht veröffentlicht wurde. Herkunft: NEU (vormals ADMIN-F-040); Zustände, Bearbeiten nach Veröffentlichung, erneutes Veröffentlichen und Pflichtangaben festgelegt mit dem Change `news-redaktion`, 2026-11-26. Ein Tippfehler in einer veröffentlichten Meldung soll sich beheben lassen, ohne die Meldung zurückzuziehen und neu anzulegen; ein unveränderter Zeitpunkt verhindert, dass eine korrigierte Meldung wie eine neue nach oben springt. Teilerfolg beim Veröffentlichen ergänzt mit dem Change `fehler-anmeldung-verwaltung-mensa`, 2026-12-22.

#### Scenario: Meldung anlegen und veröffentlichen
- **WHEN** ein Konto mit Rolle FSR-Redaktion eine neue Meldung anlegt und veröffentlicht
- **THEN** erscheint die Meldung als FSR-News in der Meldungsliste der App

#### Scenario: Entwurf bleibt unsichtbar
- **WHEN** ein Konto mit Rolle FSR-Redaktion eine Meldung anlegt, aber nicht veröffentlicht
- **THEN** erscheint sie nicht in der Meldungsliste der App

#### Scenario: Veröffentlichte Meldung korrigieren
- **WHEN** ein Konto mit Rolle FSR-Redaktion den Text einer veröffentlichten Meldung ändert und speichert
- **THEN** zeigt die Meldungsliste der App den geänderten Text mit unverändertem Veröffentlichungszeitpunkt

#### Scenario: Leerer Titel
- **WHEN** eine Meldung mit leerem Titel gespeichert werden soll
- **THEN** weist das System den Vorgang mit einem Hinweis auf die fehlende Pflichtangabe ab

#### Scenario: Veröffentlichen scheitert nach dem Speichern
- **WHEN** das Speichern gelingt und das anschließende Veröffentlichen scheitert
- **THEN** meldet das System „gespeichert, aber nicht veröffentlicht", und ein erneuter Versuch veröffentlicht denselben Entwurf

### Requirement: Pflege von Laufwege-Einträgen

Das System muss der Rolle FSR-Redaktion das Anlegen, Ändern und Entfernen von Laufwege-Einträgen zwischen zwei Raumkennungen mit zugehörigem Distanzmaß ermöglichen. Vor dem Entfernen eines Eintrags muss das System nachfragen und ihn dabei benennen; eine leere, neu angelegte Zeile entfällt ohne Rückfrage. Das Distanzmaß ist eine Zahl ab 0 in Minuten, mit Komma oder Punkt als Dezimalzeichen; angezeigt wird es in der Schreibweise der Oberflächensprache. Fehlt es oder ist es ungültig, darf das System nichts speichern und muss die Zeile nennen. Herkunft: NEU (vormals ADMIN-F-090). Eingabe und Prüfung des Distanzmaßes ergänzt mit dem Change `fehler-anmeldung-verwaltung-mensa`, 2026-12-22.

#### Scenario: Laufwege-Eintrag anlegen
- **WHEN** eine Redaktionsperson zwei Raumkennungen und ein Distanzmaß eingibt
- **THEN** legt das System den Laufwege-Eintrag an

#### Scenario: Laufweg entfernen
- **WHEN** eine Redaktionsperson „Entfernen" an einem ausgefüllten Laufweg auslöst
- **THEN** fragt das System unter Nennung der beiden Raumkennungen nach und entfernt erst nach Bestätigung

#### Scenario: Raumkennung fehlt
- **WHEN** eine Redaktionsperson speichert und in einer Zeile nur eine der beiden Raumkennungen steht
- **THEN** speichert das System nichts, nennt den Grund und behält alle Eingaben

#### Scenario: Dezimalzahl eingeben
- **WHEN** eine Redaktionsperson „1,5" oder „1.5" eingibt und speichert
- **THEN** speichert das System 1,5 Minuten

#### Scenario: Ungültiges Distanzmaß
- **WHEN** eine Redaktionsperson mit leerem oder ungültigem Distanzmaß speichert
- **THEN** speichert das System nichts, nennt den Grund und behält alle Eingaben

### Requirement: Pflege der Stammdaten-Listen

Das System muss der Rolle FSR-Redaktion das Anlegen, Ändern und Entfernen von Einträgen der Mensa-Liste, der Raumliste und der Links-/Downloads-Liste ermöglichen. Vor dem Entfernen eines Eintrags muss das System nachfragen und ihn dabei benennen; eine leere, neu angelegte Zeile entfällt ohne Rückfrage. Zu einer Mensa sind dabei Anzeigereihenfolge und Zugehörigkeit zur Standardauswahl zu pflegen; Öffnungszeiten, Anschrift, Beschreibung und Kartenverweis sind es nicht — sie stammen aus der Mensa-Schnittstelle und dürfen in der Verwaltung nicht als pflegbare Felder erscheinen. Die Anzeigereihenfolge ist eine ganze Zahl; ist sie leer oder ungültig, darf das System nichts speichern und muss das Feld nennen. Herkunft: NEU (vormals ADMIN-F-180), Öffnungszeiten und die aus der Schnittstelle stammenden Standortangaben am 2026-09-22 aus dem Pflegeumfang genommen. Das abgelöste Backend `app.fsrfb4.de` pflegte diese Daten über ein Formular ohne Übersicht, Validierung oder Historie und veraltete dadurch (siehe Capability `integrations`, INT-008, „Lese-/Schreibtrennung bei `/data`"). Gespeichert wird je Liste als Ganzes (vollständige Ersetzung), abgesichert gegen gleichzeitige Bearbeitung durch dieselbe optimistische Nebenläufigkeitskontrolle wie bei Meldungsentwürfen (`If-Match`, siehe Abschnitt „Fehlerfälle"). Strukturell fehlerhafte Eingaben (leere oder doppelte Kennungen) werden als `400` abgewiesen, nicht erst beim Speichern. Prüfung der Zahlenfelder ergänzt mit dem Change `fehler-anmeldung-verwaltung-mensa`, 2026-12-22.

#### Scenario: Raum-Eintrag entfernen
- **WHEN** eine Redaktionsperson einen Eintrag aus der Raumliste entfernt
- **THEN** speichert das System die Raumliste ohne diesen Eintrag als neue Gesamtfassung

#### Scenario: Mensa-Eintrag bearbeiten
- **WHEN** eine Redaktionsperson einen Eintrag der Mensa-Liste bearbeitet
- **THEN** bietet das System Anzeigereihenfolge und Standardauswahl zur Bearbeitung an, aber keine Öffnungszeiten, Anschrift, Beschreibung oder Kartenverweise

#### Scenario: Entfernen mit Rückfrage
- **WHEN** eine Redaktionsperson „Entfernen" an einem ausgefüllten Eintrag auslöst und abbricht
- **THEN** bleibt der Eintrag im Entwurf erhalten

#### Scenario: Ungültige Anzeigereihenfolge
- **WHEN** eine Redaktionsperson mit leerer oder nicht ganzzahliger Anzeigereihenfolge speichert
- **THEN** speichert das System nichts, nennt das Feld und behält alle Eingaben

### Requirement: Ändern von Semesterterminen und Ticket-Bildausschnitt

Das System muss der Rolle FSR-Redaktion das Ändern der Semestertermine und des Ticket-Bildausschnitts ermöglichen. Die Werte des Bildausschnitts sind ganze Zahlen; ist einer leer oder ungültig, darf das System nichts speichern und muss das Feld nennen. Herkunft: NEU (vormals ADMIN-F-190). Der App wird derselbe Bestand kontofrei ausgeliefert (siehe Capability `backend-and-api`, API-F-230), mit einem im Anwendungspaket mitgelieferten Ausgangsbestand als Rückfall (API-F-235). Prüfung der Zahlenfelder ergänzt mit dem Change `fehler-anmeldung-verwaltung-mensa`, 2026-12-22.

#### Scenario: Semestertermine aktualisieren
- **WHEN** eine Redaktionsperson die Semestertermine für das kommende Semester einträgt
- **THEN** übernimmt das System die neuen Termine und liefert sie kontofrei an die App aus

#### Scenario: Geleerter Bildausschnitt-Wert
- **WHEN** eine Redaktionsperson mit einem leeren Wert des Bildausschnitts speichert
- **THEN** speichert das System nichts, statt den Wert als 0 zu übernehmen
