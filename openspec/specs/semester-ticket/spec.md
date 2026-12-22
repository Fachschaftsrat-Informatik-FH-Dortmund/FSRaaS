## Purpose

Ermöglicht Studierenden den schnellen Zugriff auf ihr Semesterticket (NRW-Ticket) als Bilddatei, ohne bei jeder Fahrscheinkontrolle eine externe App oder PDF-Ablage öffnen zu müssen. Vormals `specs/features/semester-ticket/spec.md` (Präfix `TICKET`), migriert nach ADR 0019. Owner: FSR FB4.

## Requirements

### Requirement: Import eines Semesterticket-Bilds

Das System muss der Nutzerin den Import eines Semesterticket-Bilds aus einer PDF- oder Bilddatei ermöglichen, die sie über die Dateiauswahl des Betriebssystems wählt. Aus einer PDF-Datei übernimmt das System die erste Seite. Als Bilddatei nimmt es PNG und JPEG an. Ist die gewählte Datei kein unterstütztes Format oder lässt sie sich nicht lesen, muss das System eine Fehlermeldung mit Hinweis auf die unterstützten Formate zeigen und kein Ticket speichern. Ein bereits hinterlegtes Ticket muss erhalten bleiben, bis das neue vollständig gespeichert ist. Herkunft: Alt: lib/areas/ticket/viewmodels/ticket_overview_viewmodel.dart:59 (vormals TICKET-F-010); Bildformate, Fehlerfall und Ersetzen ohne Verlust präzisiert mit dem Change `semesterticket`, 2026-12-03, aus den Abschnitten „UI-Flows & Zustände" und „Fehlerfälle" dieser Capability.

#### Scenario: Import aus PDF
- **WHEN** die Nutzerin eine PDF-Datei mit ihrem Semesterticket importiert
- **THEN** übernimmt das System das Ticket-Bild aus der ersten Seite der Datei

#### Scenario: Import aus Bilddatei
- **WHEN** die Nutzerin eine PNG- oder JPEG-Datei mit ihrem Semesterticket importiert
- **THEN** übernimmt das System das Bild unverändert als Ticket

#### Scenario: Nicht unterstütztes Format
- **WHEN** die Nutzerin eine Datei wählt, die weder PDF noch PNG noch JPEG ist oder sich nicht lesen lässt
- **THEN** zeigt das System eine Fehlermeldung mit Hinweis auf die unterstützten Formate und speichert kein Ticket

#### Scenario: Fehlgeschlagener Import ersetzt kein vorhandenes Ticket
- **WHEN** bereits ein Ticket hinterlegt ist und der Import eines neuen Tickets fehlschlägt
- **THEN** bleibt das bisher hinterlegte Ticket unverändert erhalten und wird weiter angezeigt

### Requirement: Lokale Speicherung des importierten Tickets

Das System muss das importierte Ticket lokal auf dem Gerät speichern. Herkunft: Alt: lib/areas/ticket/viewmodels/ticket_overview_viewmodel.dart:82 (vormals TICKET-F-020).

#### Scenario: Ticket nach Neustart verfügbar
- **WHEN** die App nach einem Import neu gestartet wird
- **THEN** ist das Ticket weiterhin lokal verfügbar

### Requirement: Verschlüsselte Ablage des Tickets

Das System muss das gespeicherte Ticket verschlüsselt ablegen. Herkunft: Alt: bewusst verworfen (vormals TICKET-F-030). Die Alt-App legt das Ticket unverschlüsselt im Dokumentenverzeichnis ab (`ticket_overview_viewmodel.dart:82-89`, siehe Capability `security-and-privacy` und `data-and-storage`, DATA-F-040); für die Neuentwicklung ist verschlüsselte Ablage verbindlich, da das Ticket ein personenbezogener Fahrausweis ist.

#### Scenario: Ticket verschlüsselt gespeichert
- **WHEN** ein Ticket importiert wird
- **THEN** legt das System es verschlüsselt ab, nicht als unverschlüsselte Datei im Dateisystem

### Requirement: Erhöhte Bildschirmhelligkeit bei der Anzeige

Solange die Einstellung „Bildschirmhelligkeit in der Ticketansicht erhöhen" aktiv ist, muss das System beim Anzeigen des Tickets die Bildschirmhelligkeit erhöhen und beim Verlassen der Ansicht zurücksetzen. Wechselt die App während der Anzeige in den Hintergrund, muss das System die Helligkeit zurücksetzen und sie bei der Rückkehr in die weiterhin geöffnete Ticketansicht erneut erhöhen. Herkunft: Alt: lib/areas/ticket/screens/ticket_viewer_page.dart (vormals TICKET-F-040); Kopplung an die Einstellung (Capability `settings`) sowie Hintergrund und Rückkehr ergänzt mit dem Change `semesterticket`, 2026-12-03, nach `lib/utils/helpers/app_state_oberserver.dart:14-55` (L-062/L-063).

#### Scenario: Helligkeit beim Verlassen zurückgesetzt
- **WHEN** die Nutzerin die Ticketansicht verlässt
- **THEN** setzt das System die Bildschirmhelligkeit zuverlässig auf den vorherigen Wert zurück

#### Scenario: App wechselt in den Hintergrund
- **WHEN** die App bei geöffneter Ticketansicht in den Hintergrund wechselt
- **THEN** setzt das System die Bildschirmhelligkeit auf den vorherigen Wert zurück

#### Scenario: Rückkehr in die Ticketansicht
- **WHEN** die Nutzerin aus dem Hintergrund in die noch geöffnete Ticketansicht zurückkehrt
- **THEN** erhöht das System die Bildschirmhelligkeit erneut

#### Scenario: Einstellung deaktiviert
- **WHEN** die Einstellung „Bildschirmhelligkeit in der Ticketansicht erhöhen" deaktiviert ist und die Ticketansicht geöffnet wird
- **THEN** lässt das System die Bildschirmhelligkeit unverändert

### Requirement: Löschen des hinterlegten Tickets

Das System muss der Nutzerin das Löschen des hinterlegten Tickets über einen sichtbaren Bedienweg mit vorheriger Bestätigung ermöglichen. Herkunft: Alt: alte apps/fb4_app-main/fb4_app-main/lib/areas/more/screens/settings_page.dart:62 (vormals TICKET-F-050).

#### Scenario: Löschen mit Bestätigung
- **WHEN** die Nutzerin das Löschen des Tickets auslöst
- **THEN** fragt das System vor dem Löschen eine Bestätigung ab

### Requirement: Betriebssystem-Schnellzugriff auf die Ticketansicht

Das System muss einen Betriebssystem-Schnellzugriff auf die Ticketansicht bereitstellen. Herkunft: Alt: lib/utils/plugins/quick_actions_manager.dart (vormals TICKET-F-060).

#### Scenario: Schnellzugriff öffnet Ticketansicht
- **WHEN** die Nutzerin den Betriebssystem-Schnellzugriff der App auslöst
- **THEN** öffnet das System direkt die Ticketansicht

### Requirement: Zoom- und verschiebbare Ticketanzeige

Das System muss das angezeigte Ticket zoom- und verschiebbar darstellen. Neben den Gesten Zwei-Finger-Zoom, Verschieben und Doppeltipp muss das System Vergrößern, Verkleinern und Zurücksetzen über sichtbare Schaltflächen anbieten. Herkunft: Alt: lib/areas/ticket/screens/ticket_viewer_page.dart:77-104 (vormals TICKET-F-070); gestenfreier Bedienweg ergänzt mit dem Change `semesterticket`, 2026-12-03, weil Capability `ux-and-theming` keine Aktion allein über eine Geste zulässt.

#### Scenario: Ticket vergrößern
- **WHEN** die Nutzerin das angezeigte Ticket vergrößert
- **THEN** lässt das System Zoom und Verschieben des Bildausschnitts zu

#### Scenario: Vergrößern ohne Geste
- **WHEN** die Nutzerin die Schaltfläche zum Vergrößern antippt
- **THEN** vergrößert das System die Anzeige, ohne dass eine Mehrfinger-Geste nötig ist

### Requirement: Serverseitig gepflegter Bildausschnitt

Das System muss den für die Anzeige verwendeten Bildausschnitt aus einer serverseitig gepflegten Angabe beziehen, statt ihn fest im Quellcode zu hinterlegen. Die Angabe nennt die linke, obere, rechte und untere Kante des Ausschnitts in PDF-Punkten (1/72 Zoll), gemessen von der oberen linken Ecke der ersten Seite. Das System muss den Ausschnitt bei jeder Anzeige auf das hinterlegte Ticket anwenden, nicht einmalig beim Import. Herkunft: Recherche: alte apps/android-fb4, util/TicketUtil.java, 2026-08-25 (vormals TICKET-F-080). Die Android-Alt-App bezieht die Koordinaten als Fernkonfiguration vom Backend (Schlüssel `ticket_rect_coordinates`, siehe Capability `integrations`, INT-008/INT-017); dieses Muster wird übernommen, entspricht API-F-230 in Capability `backend-and-api`. Einheit und Anwendungszeitpunkt festgelegt mit dem Change `semesterticket`, 2026-12-03: Die Alt-App rechnete in Pixeln eines fest gewählten Renderrasters, was die Angabe an eine Auflösung band.

#### Scenario: Geänderter Bildausschnitt ohne App-Update
- **WHEN** der FSR die serverseitig gepflegte Ausschnitts-Angabe ändert
- **THEN** verwendet das System den neuen Ausschnitt, ohne dass ein App-Update nötig ist

#### Scenario: Geänderter Ausschnitt bei bereits importiertem Ticket
- **WHEN** der FSR den Ausschnitt ändert, nachdem die Nutzerin ihr Ticket importiert hat
- **THEN** zeigt das System das bereits hinterlegte Ticket mit dem neuen Ausschnitt an, ohne dass die Nutzerin es erneut importieren muss

### Requirement: Vollständige Anzeige bei unerwartetem Fahrausweis-Aufbau

Falls der importierte Fahrausweis nicht dem erwarteten Aufbau entspricht, muss das System ihn dennoch vollständig anzeigen, statt einen leeren oder falsch beschnittenen Ausschnitt zu zeigen. Als nicht dem erwarteten Aufbau entsprechend gilt der Fahrausweis, wenn der gepflegte Ausschnitt ganz oder teilweise außerhalb der ersten Seite liegt, keine Fläche hat oder nicht gepflegt ist (alle Kanten 0), und wenn das Ticket als Bilddatei statt als PDF importiert wurde. Herkunft: Alt: bewusst verworfen (vormals TICKET-F-090). Ergänzt das Requirement „Serverseitig gepflegter Bildausschnitt" um das Verhalten für den Fall, dass auch die gepflegte Angabe nicht passt — ein vollständig angezeigtes Dokument ist bei einer Fahrscheinkontrolle brauchbar, ein leerer Ausschnitt nicht. Die prüfbaren Auslöser wurden mit dem Change `semesterticket`, 2026-12-03, festgelegt; ein Bild trägt kein Seitenmaß in PDF-Punkten, auf das sich der Ausschnitt beziehen könnte.

#### Scenario: Unerwarteter Aufbau des importierten Dokuments
- **WHEN** der importierte Fahrausweis nicht dem erwarteten Aufbau entspricht
- **THEN** zeigt das System das vollständige Dokument an, statt eines leeren oder falsch beschnittenen Ausschnitts

#### Scenario: Ausschnitt größer als die Seite
- **WHEN** der gepflegte Ausschnitt über den Rand der ersten Seite des importierten Fahrausweises hinausreicht
- **THEN** zeigt das System die vollständige Seite an

#### Scenario: Ausschnitt nicht gepflegt
- **WHEN** die gepflegte Ausschnitts-Angabe fehlt oder alle Kanten 0 sind
- **THEN** zeigt das System die vollständige Seite an

#### Scenario: Ticket als Bild importiert
- **WHEN** das Ticket aus einer Bilddatei importiert wurde
- **THEN** zeigt das System das vollständige Bild an

### Requirement: Umschalten zwischen Ausschnitt und Gesamtdokument

Während das System einen Ausschnitt des Tickets anzeigt, muss es der Nutzerin das Umschalten auf das vollständige Dokument und zurück ermöglichen. Herkunft: NEU, entschieden mit dem Change `semesterticket`, 2026-12-03. Das Requirement „Vollständige Anzeige bei unerwartetem Fahrausweis-Aufbau" erkennt nur einen Ausschnitt, der nicht auf die Seite passt; einen Ausschnitt, der auf die Seite passt, aber nach einer Layoutänderung des Ausstellers das Falsche zeigt, kann die App nicht erkennen. Die Nutzerin bei einer Kontrolle auf das richtige Bild zu bringen, darf dann nicht vom nächsten Stammdatenstand abhängen.

#### Scenario: Ausschnitt zeigt das Falsche
- **WHEN** die Nutzerin bei angezeigtem Ausschnitt „Ganzes Dokument" wählt
- **THEN** zeigt das System die vollständige Seite des Tickets an

#### Scenario: Zurück zum Ausschnitt
- **WHEN** die Nutzerin bei vollständig angezeigtem Dokument „Ausschnitt" wählt
- **THEN** zeigt das System wieder den gepflegten Ausschnitt an

## Erläuterungen

**Automatischer Ticket-Bezug — geprüft und zurückgestellt.** Die Android-Alt-App lädt das NRW-Ticket automatisch aus dem Hochschulportal (`activities/ticket/TicketDownloadActivity.java`, `worker/TicketDownloadWorker.java`), dokumentiert als INT-017 in Capability `integrations`. Das Verfahren ist für die Neuentwicklung ausgeschlossen, weil es Benutzername und Passwort des Hochschulkontos entgegennimmt, geräteseitig vorhält und wiederholt erneut sendet — untersagt durch Capability `security-and-privacy` (SEC-F-040) und Capability `backend-and-api` (API-F-110). Entschieden 2026-08-25: Zunächst wird mit der Authentik-Federation (INT-012) geprüft, ob sich das Ticket über einen offiziellen, tokenbasierten Weg beziehen lässt; bis dahin bleibt es beim manuellen Import.

## Datenmodell

Ticket-Bild: Binärdaten, Importzeitpunkt. Speicherregeln: Capability `data-and-storage` (DATA-F-030/040).

## Externe Schnittstellen

Keine — der Import erfolgt ausschließlich aus lokal auf dem Gerät verfügbaren Dateien, keine Anbindung an ein Ticketsystem.

## UI-Flows & Zustände

| Zustand | Verhalten |
|---|---|
| Leer (kein Ticket hinterlegt) | Hinweis auf den Import als nächsten Schritt |
| Anzeige | Erhöhte Helligkeit |
| Import fehlgeschlagen (ungültiges Dateiformat) | Fehlermeldung mit Hinweis auf unterstützte Formate |

## Offline-Verhalten

Das Ticket ist laut Capability `architecture` (ARCH-F-100) vollständig offline verfügbar, da rein lokal gespeichert.

## Fehlerfälle

| Fall | Reaktion |
|---|---|
| Importierte Datei ist kein unterstütztes Bild-/PDF-Format | Fehlermeldung, kein Ticket gespeichert |
| Gerätespeicher voll beim Import | Fehlermeldung, bestehendes Ticket bleibt unverändert erhalten |

## Nicht-funktionale Anforderungen

Keine über Capability `non-functional` hinausgehenden Anforderungen.

## Bewusst nicht übernommenes Altverhalten

- Unverschlüsselte Ablage des Ticket-Bilds im Dateisystem — Grund: personenbezogener Fahrausweis erfordert Verschlüsselung, siehe Requirement „Verschlüsselte Ablage des Tickets". Gilt für beide Alt-Apps; die Android-Alt-App legt das PDF zusätzlich im externen App-Verzeichnis ab (N-003).
- Automatischer Ticket-Bezug über Formular-Login am Hochschulportal — Grund: erfordert dauerhaftes Vorhalten und wiederholtes Senden des Hochschulpassworts, siehe INT-017 und Capability `security-and-privacy` (SEC-F-040).
- Fest im Quellcode hinterlegter Bildausschnitt — Grund: bricht bei jeder Layoutänderung des Ausstellers, siehe Requirement „Serverseitig gepflegter Bildausschnitt".
- Push-Benachrichtigung „neues Ticket verfügbar" (Android-Alt-App, Thema `Ticket`, AND-029) — Grund: unmittelbare Folge des ausgeschlossenen automatischen Bezugs (INT-017); ohne serverseitige Portalabfrage kann das Backend das Erscheinen eines neuen Tickets nicht erkennen.

## Offene Fragen

- Ob die Authentik-Federation einen tokenbasierten Weg zum selben Dokument eröffnet, ist offen — zu prüfen, sobald die Federation steht.
- Die WhatsApp-Recherche (`specs/product/whatsapp-feedback-inventory.md`) bestätigt akuten Bedarf an einem automatisierten Download: Studis berichten von Fehlern beim Laden des digitalen Tickets und nennen die Dritt-App „Yourwallet" als funktionierende Alternative. Vor jeder funktionalen Anforderung zu automatisiertem Ticket-Download muss zuerst der Endpunkt/die Datenquelle geklärt werden (Recherche: WhatsApp-Chat praktische-informatik-ws-23-24, 2026-08-25). Priorisierung entschieden 2026-08-25: Spike wird priorisiert verfolgt.
- Ob eine leichtgewichtige, portalunabhängige Erinnerung zum Semesterwechsel sinnvoll ist (analog Capability `schedule`, SCHED-F-180: Hinweis „neues Semester begonnen, Ticket ggf. neu importieren" statt einer echten „neues Ticket verfügbar"-Erkennung wie bei AND-029) — vom FSR FB4 zu entscheiden, keine Anforderung mit festem Titel, solange nicht entschieden.
