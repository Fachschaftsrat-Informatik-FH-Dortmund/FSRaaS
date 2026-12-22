## MODIFIED Requirements

### Requirement: Gleicher Funktionsumfang in App und Weboberfläche

Das System muss denselben fachlichen Funktionsumfang in der App und in der Weboberfläche bereitstellen. Rückmeldungen über Erfolg und Fehler einer Verwaltungshandlung müssen in beiden Oberflächen sichtbar sein. Herkunft: NEU (vormals ADMIN-F-030).

#### Scenario: Meldung in beiden Oberflächen bearbeitbar
- **WHEN** eine Verwaltungshandlung in der App verfügbar ist
- **THEN** steht dieselbe Handlung mit gleichem Ergebnis auch in der Weboberfläche zur Verfügung

#### Scenario: Abgelehnte Handlung im Web
- **WHEN** in der Weboberfläche eine Verwaltungshandlung fehlschlägt
- **THEN** zeigt das System den Grund im Bildschirm an

### Requirement: Pflege von Laufwege-Einträgen

Das System muss der Rolle FSR-Redaktion das Anlegen, Ändern und Entfernen von Laufwege-Einträgen zwischen zwei Raumkennungen mit zugehörigem Distanzmaß ermöglichen. Vor dem Entfernen eines Eintrags muss das System nachfragen und ihn dabei benennen; eine leere, neu angelegte Zeile entfällt ohne Rückfrage. Herkunft: NEU (vormals ADMIN-F-090).

#### Scenario: Laufwege-Eintrag anlegen
- **WHEN** eine Redaktionsperson zwei Raumkennungen und ein Distanzmaß eingibt
- **THEN** legt das System den Laufwege-Eintrag an

#### Scenario: Laufweg entfernen
- **WHEN** eine Redaktionsperson „Entfernen" an einem ausgefüllten Laufweg auslöst
- **THEN** fragt das System unter Nennung der beiden Raumkennungen nach und entfernt erst nach Bestätigung

#### Scenario: Raumkennung fehlt
- **WHEN** eine Redaktionsperson speichert und in einer Zeile nur eine der beiden Raumkennungen steht
- **THEN** speichert das System nichts, nennt den Grund und behält alle Eingaben

### Requirement: Pflege der Stammdaten-Listen

Das System muss der Rolle FSR-Redaktion das Anlegen, Ändern und Entfernen von Einträgen der Mensa-Liste, der Raumliste und der Links-/Downloads-Liste ermöglichen. Vor dem Entfernen eines Eintrags muss das System nachfragen und ihn dabei benennen; eine leere, neu angelegte Zeile entfällt ohne Rückfrage. Zu einer Mensa sind dabei Anzeigereihenfolge und Zugehörigkeit zur Standardauswahl zu pflegen; Öffnungszeiten, Anschrift, Beschreibung und Kartenverweis sind es nicht — sie stammen aus der Mensa-Schnittstelle und dürfen in der Verwaltung nicht als pflegbare Felder erscheinen. Herkunft: NEU (vormals ADMIN-F-180), Öffnungszeiten und die aus der Schnittstelle stammenden Standortangaben am 2026-09-22 aus dem Pflegeumfang genommen. Das abgelöste Backend `app.fsrfb4.de` pflegte diese Daten über ein Formular ohne Übersicht, Validierung oder Historie und veraltete dadurch (siehe Capability `integrations`, INT-008, „Lese-/Schreibtrennung bei `/data`"). Gespeichert wird je Liste als Ganzes (vollständige Ersetzung), abgesichert gegen gleichzeitige Bearbeitung durch dieselbe optimistische Nebenläufigkeitskontrolle wie bei Meldungsentwürfen (`If-Match`, siehe Abschnitt „Fehlerfälle"). Strukturell fehlerhafte Eingaben (leere oder doppelte Kennungen) werden als `400` abgewiesen, nicht erst beim Speichern.

#### Scenario: Raum-Eintrag entfernen
- **WHEN** eine Redaktionsperson einen Eintrag aus der Raumliste entfernt
- **THEN** speichert das System die Raumliste ohne diesen Eintrag als neue Gesamtfassung

#### Scenario: Mensa-Eintrag bearbeiten
- **WHEN** eine Redaktionsperson einen Eintrag der Mensa-Liste bearbeitet
- **THEN** bietet das System Anzeigereihenfolge und Standardauswahl zur Bearbeitung an, aber keine Öffnungszeiten, Anschrift, Beschreibung oder Kartenverweise

#### Scenario: Entfernen mit Rückfrage
- **WHEN** eine Redaktionsperson „Entfernen" an einem ausgefüllten Eintrag auslöst und abbricht
- **THEN** bleibt der Eintrag im Entwurf erhalten
