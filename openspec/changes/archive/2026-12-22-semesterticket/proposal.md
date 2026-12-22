## Why

Roadmap-Schritt 8 (`specs/product/roadmap.md` Abschnitt 4) verlangt „TICKET
vollständig — Bestandsfunktion abgelöst". In der App ist der Bereich
`app/src/areas/semester-ticket/` bis heute ein Platzhalter („Kommt bald"),
obwohl beide Alt-Apps das Ticket anzeigen (L-054 bis L-063, AND-030/031) und
der Schnellzugriff „Semesterticket" (SHELL-F-040) bereits auf diese leere
Ansicht zeigt. Wer bei einer Fahrscheinkontrolle die neue App öffnet, findet
dort heute nichts.

Schritt 8 hängt nicht am FH-Stundenplandienst und nicht am Backend: Das Ticket
kommt ausschließlich vom Gerät, der einzige Serverbezug ist der bereits
gepflegte Ticket-Bildausschnitt in `GET /stammdaten`.

## What Changes

- **Import** des Tickets über die Systemdateiauswahl, aus einer PDF-Datei
  (erste Seite) oder aus einer Bilddatei (PNG, JPEG). Kein automatischer
  Bezug: Das Verfahren der Android-Alt-App (INT-017) bleibt nach SEC-F-040
  ausgeschlossen, die Spec führt das bereits so.
- **Verschlüsselte lokale Ablage**: AES-256-GCM, Schlüssel im gesicherten
  Systemspeicher, verschlüsselte Datei im App-eigenen Dokumentenbereich.
  Nichts geht ans Backend.
- **Anzeige des Ausschnitts** aus dem serverseitig gepflegten
  Bildausschnitt. Der Ausschnitt wird bei jeder Anzeige angewendet, nicht beim
  Import — ein geänderter Ausschnitt wirkt damit auch auf ein bereits
  importiertes Ticket. Die Einheit des Ausschnitts (PDF-Punkte der ersten
  Seite) wird im Vertrag festgeschrieben; heute ist sie nirgends definiert.
- **Rückfall auf das Gesamtdokument**, wenn der Ausschnitt nicht gepflegt ist,
  nicht auf die Seite passt oder das Ticket als Bild importiert wurde, dazu
  ein jederzeit verfügbarer Umschalter „Ganzes Dokument / Ausschnitt" für den
  Fall, dass der Ausschnitt zwar passt, aber das Falsche zeigt.
- **Zoom und Verschieben** per Zwei-Finger-Geste und Doppeltipp, mit
  Schaltflächen als gestenfreiem Bedienweg.
- **Erhöhte Bildschirmhelligkeit** in der Ticketansicht, abschaltbar in den
  Einstellungen (SET-F-050, bisher nicht umgesetzt). Zurücksetzen beim
  Verlassen der Ansicht und beim Wechsel der App in den Hintergrund, erneutes
  Erhöhen bei der Rückkehr (L-063).
- **Löschen** des Tickets auf der Ticketansicht, mit Bestätigung als Pop-up.
- **Ersetzen** eines vorhandenen Tickets durch einen neuen Import; das alte
  bleibt erhalten, bis der neue Import vollständig gespeichert ist.
- **Zustimmungs-Gate**: Die Ticketansicht ist eine Funktion mit
  personenbezogenen Daten und liegt hinter `RequiresConsent` (SHELL-F-030
  zählt das Ticket nicht zu den Basisfunktionen).
- Der Schnellzugriff (SHELL-F-040) existiert bereits und zeigt ab jetzt auf
  eine nutzbare Ansicht.

Bewusst nicht Teil dieses Schnitts:

- **Tokenbasierter Ticket-Bezug über die Authentik-Federation** — offener Punkt
  der Capability (Abschnitt „Offene Fragen"), hängt an INT-012 und an einer
  Klärung mit der Hochschul-IT. Nicht auf Verdacht umgesetzt.
- **Erinnerung zum Semesterwechsel** („Ticket ggf. neu importieren") — laut
  Capability vom FSR FB4 noch nicht entschieden, daher weggelassen.
- **„Alle lokalen Daten löschen"** (DATA-F-160) — gehört zu Schritt 10. Die
  Ticketablage stellt dafür eine Löschfunktion bereit, die diese Aktion später
  aufruft.
- **Ticket im Web-Export** — die PC-Verwaltungsoberfläche hat keinen
  gesicherten Systemspeicher; dort zeigt die Ansicht einen Hinweis statt des
  Imports.

## Capabilities

### New Capabilities

_Keine._

### Modified Capabilities

- `semester-ticket`: Präzisiert den Import (erste PDF-Seite, Bildformate,
  Fehlerfall, Ersetzen ohne Verlust), den serverseitigen Bildausschnitt
  (Einheit, Anwendung zur Anzeigezeit, ungepflegter Ausschnitt), den Rückfall
  auf das Gesamtdokument (prüfbare Auslöser) und die Helligkeit
  (Einstellung, Hintergrund/Rückkehr). Neu: Umschalten zwischen Ausschnitt und
  Gesamtdokument.

## Impact

- **App**: `app/src/areas/semester-ticket/` (Ablage, Import, Ausschnittslogik,
  Zoom-Logik, Ansicht), `app/src/areas/settings/screens/SettingsScreen.tsx`
  (Helligkeitsschalter), `app/src/areas/admin/screens/StammdatenScreen.tsx`
  (Hinweis zur Einheit des Ausschnitts), i18n de/en.
- **Natives Modul**: neues lokales Expo-Modul `app/modules/ticket-pdf`
  (Android `PdfRenderer`, iOS PDFKit — beide Teil des Betriebssystems), das
  die erste PDF-Seite als Bild rendert. Keine Fremdbibliothek.
- **Neue Abhängigkeiten**: `expo-brightness` (Fensterhelligkeit), dazu wird
  `expo-file-system` (Ablage und Systemdateiauswahl) direkte statt transitive
  Abhängigkeit. Beide Expo-eigen, MIT, ohne Google-/Firebase-Anteile
  (NFR-N-170/210).
- **Vertrag**: nur die Beschreibung des Schemas `Bildausschnitt` (Einheit,
  Bedeutung von 0/0/0/0); keine Feld- oder Typänderung, kein Backend-Code.
- **Android-Manifest**: `WRITE_SETTINGS`, das das Config-Plugin von
  `expo-brightness` hinzufügen würde, wird ausdrücklich ausgeschlossen (nur
  Fensterhelligkeit nötig).
