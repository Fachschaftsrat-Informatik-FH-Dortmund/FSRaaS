## MODIFIED Requirements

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

### Requirement: Zoom- und verschiebbare Ticketanzeige

Das System muss das angezeigte Ticket zoom- und verschiebbar darstellen. Neben den Gesten Zwei-Finger-Zoom, Verschieben und Doppeltipp muss das System Vergrößern, Verkleinern und Zurücksetzen über sichtbare Schaltflächen anbieten. Herkunft: Alt: lib/areas/ticket/screens/ticket_viewer_page.dart:77-104 (vormals TICKET-F-070); gestenfreier Bedienweg ergänzt mit dem Change `semesterticket`, 2026-12-03, weil Capability `ux-and-theming` keine Aktion allein über eine Geste zulässt.

#### Scenario: Ticket vergrößern
- **WHEN** die Nutzerin das angezeigte Ticket vergrößert
- **THEN** lässt das System Zoom und Verschieben des Bildausschnitts zu

#### Scenario: Vergrößern ohne Geste
- **WHEN** die Nutzerin die Schaltfläche zum Vergrößern antippt
- **THEN** vergrößert das System die Anzeige, ohne dass eine Mehrfinger-Geste nötig ist

## ADDED Requirements

### Requirement: Umschalten zwischen Ausschnitt und Gesamtdokument

Während das System einen Ausschnitt des Tickets anzeigt, muss es der Nutzerin das Umschalten auf das vollständige Dokument und zurück ermöglichen. Herkunft: NEU, entschieden mit dem Change `semesterticket`, 2026-12-03. Das Requirement „Vollständige Anzeige bei unerwartetem Fahrausweis-Aufbau" erkennt nur einen Ausschnitt, der nicht auf die Seite passt; einen Ausschnitt, der auf die Seite passt, aber nach einer Layoutänderung des Ausstellers das Falsche zeigt, kann die App nicht erkennen. Die Nutzerin bei einer Kontrolle auf das richtige Bild zu bringen, darf dann nicht vom nächsten Stammdatenstand abhängen.

#### Scenario: Ausschnitt zeigt das Falsche
- **WHEN** die Nutzerin bei angezeigtem Ausschnitt „Ganzes Dokument" wählt
- **THEN** zeigt das System die vollständige Seite des Tickets an

#### Scenario: Zurück zum Ausschnitt
- **WHEN** die Nutzerin bei vollständig angezeigtem Dokument „Ausschnitt" wählt
- **THEN** zeigt das System wieder den gepflegten Ausschnitt an
