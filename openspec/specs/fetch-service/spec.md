## Purpose
Holt Stundenplan und Raumtermine des Fachbereichs aus dem Hochschulnetz und liefert sie an das eigene Backend (ADR 0022). Betrieb: `deploy/abrufdienst/README.md`. Owner: FSR FB4.

## Requirements

### Requirement: Nur ausgehende Verbindungen

Der Abrufdienst muss alle Verbindungen selbst aufbauen und darf keinen Netzwerkport öffnen. Er muss ausschließlich über HTTPS mit genau zwei Gegenstellen sprechen: der Quelle (INT-021) und dem eigenen Backend. Weiterleitungen darf er nicht folgen. Herkunft: NEU, Change `abrufdienst`, 2026-12-22 (ADR 0022).

#### Scenario: Unverschlüsselte Adresse konfiguriert
- **WHEN** eine der beiden Adressen nicht mit `https://` beginnt
- **THEN** beendet sich der Dienst beim Start mit einer Meldung, die den Eintrag nennt

#### Scenario: Quelle leitet weiter
- **WHEN** die Quelle mit einer Weiterleitung antwortet
- **THEN** wertet der Dienst das als Fehler und folgt ihr nicht

### Requirement: Schonender Umgang mit der Quelle

Der Abrufdienst muss die Quelle nacheinander abfragen, höchstens mit 100 Aufrufen je Minute. Meldet sie eine Überschreitung ihrer Grenze, muss er mindestens eine Minute warten, bevor er den Aufruf wiederholt. Herkunft: NEU, Change `abrufdienst`, 2026-12-22 (ADR 0022).

#### Scenario: Grenze der Quelle erreicht
- **WHEN** die Quelle mit 429 antwortet
- **THEN** wartet der Dienst mindestens eine Minute und wiederholt den Aufruf, höchstens dreimal

### Requirement: Sitzung erneuern

Der Abrufdienst muss vor dem ersten Abruf eine Sitzung bei der Quelle holen und sie mit gleichbleibender Kennung verwenden. Lehnt die Quelle einen Aufruf wegen fehlender oder abgelaufener Sitzung ab, muss er eine neue holen und den Aufruf genau einmal wiederholen. Herkunft: NEU, Change `abrufdienst`, 2026-12-22 (ADR 0022).

#### Scenario: Sitzung läuft während eines Abrufs ab
- **WHEN** die Quelle mitten in einem Durchlauf mit 401 antwortet
- **THEN** holt der Dienst eine neue Sitzung und setzt den Durchlauf fort

#### Scenario: Neue Sitzung hilft nicht
- **WHEN** auch der wiederholte Aufruf mit 401 beantwortet wird
- **THEN** bricht der Dienst den Durchlauf mit einem Fehler ab

### Requirement: Stundenplan liefern

Der Abrufdienst muss alle Studiengänge und für jeden die Termine aller angegebenen Fachsemester und Gruppen abrufen und als eine Lieferung an das Backend übertragen. Herkunft: NEU, Change `abrufdienst`, 2026-12-22 (ADR 0022).

#### Scenario: Vollständiger Stundenplan
- **WHEN** alle Abrufe gelingen
- **THEN** überträgt der Dienst alle Studiengänge mit ihren Terminen in einer Lieferung, auch Studiengänge ohne Termine

### Requirement: Raumtermine liefern

Der Abrufdienst muss für alle seit seinem Start im Stundenplan genannten und alle zusätzlich konfigurierten Räume die Termine von mindestens 183 Tagen ab dem laufenden Tag (Ortszeit Europe/Berlin) abrufen und als eine Lieferung übertragen. Herkunft: NEU, Change `abrufdienst`, 2026-12-22 (ADR 0022).

#### Scenario: Raum ohne Termine
- **WHEN** ein abgefragter Raum im Zeitraum keinen Termin hat
- **THEN** führt die Lieferung ihn trotzdem in der Raumliste

#### Scenario: Stundenplan nennt einen Raum nicht mehr
- **WHEN** ein früher genannter Raum im aktuellen Stundenplan fehlt
- **THEN** fragt der Dienst ihn weiterhin ab

#### Scenario: Unbekannter Raum
- **WHEN** die Quelle einen Raum nicht kennt
- **THEN** lässt der Dienst ihn aus der Raumliste weg, protokolliert das und liefert die übrigen

#### Scenario: Kein Raum abrufbar
- **WHEN** die Quelle keinen einzigen der Räume kennt
- **THEN** liefert der Dienst nichts und protokolliert einen Fehler

### Requirement: Nur vollständige Lieferungen

Scheitert ein Abruf oder weicht eine Antwort von der in INT-021 beschriebenen Struktur ab, muss der Abrufdienst die betroffene Lieferung verwerfen und den Fehler protokollieren. Das Backend behält dann den bisherigen Bestand. Stundenplan und Raumtermine sind getrennte Lieferungen; scheitert eine, muss er die andere trotzdem versuchen, soweit sie nicht von ihr abhängt. Herkunft: NEU, Change `abrufdienst`, 2026-12-22 (ADR 0022).

#### Scenario: Ein Studiengang nicht abrufbar
- **WHEN** der Abruf eines Studiengangs scheitert
- **THEN** überträgt der Dienst keinen Stundenplan

#### Scenario: Pflichtfeld fehlt
- **WHEN** in einer Antwort ein ausgewertetes Pflichtfeld fehlt oder einen anderen Typ hat
- **THEN** verwirft der Dienst die Lieferung und nennt Schnittstelle und Feld im Protokoll

#### Scenario: Stundenplan scheitert, Räume sind bekannt
- **WHEN** der Stundenplan nicht abrufbar ist, die Räume aber aus einem früheren Durchlauf bekannt sind
- **THEN** liefert der Dienst die Raumtermine trotzdem

### Requirement: Stündlicher Durchlauf

Der Abrufdienst muss beim Start und danach stündlich einen Durchlauf ausführen. Ein gescheiterter Durchlauf darf den Dienst nicht beenden und muss nach zehn Minuten wiederholt werden. Herkunft: NEU, Change `abrufdienst`, 2026-12-22 (ADR 0022).

#### Scenario: Durchlauf scheitert
- **WHEN** ein Durchlauf scheitert
- **THEN** läuft der Dienst weiter und versucht es nach zehn Minuten erneut

### Requirement: Keine vertraulichen Angaben im Protokoll

Der Abrufdienst darf weder den Schlüssel noch Sitzungs-Cookies protokollieren. Buchungsvermerke mit Namen darf er nicht übertragen. Herkunft: NEU, Change `abrufdienst`, 2026-12-22 (ADR 0022).

#### Scenario: Backend lehnt den Schlüssel ab
- **WHEN** das Backend mit 401 antwortet
- **THEN** nennt das Protokoll die Ablehnung, nicht aber den Schlüssel

#### Scenario: Buchungsvermerk
- **WHEN** die Notiz eines Raumtermins mit `gebucht von` beginnt
- **THEN** überträgt der Dienst den Termin ohne Notiz

### Requirement: Probelauf ohne Lieferung

Der Abrufdienst muss einen Probelauf anbieten, der einmal vollständig abruft, nichts überträgt und die Zahl der Studiengänge, Termine, Räume und Prüfungen sowie die abgefragten Räume in der Form der Konfiguration ausgibt. Herkunft: NEU, Change `abrufdienst`, 2026-12-22 (ADR 0022).

#### Scenario: Probelauf auf einem neuen Server
- **WHEN** der Dienst mit `--probelauf` startet
- **THEN** gibt er die Zahlen aus und endet, mit einem Fehlercode, falls ein Abruf scheiterte
