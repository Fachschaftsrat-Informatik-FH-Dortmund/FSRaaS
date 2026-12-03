## 1. Abhängigkeiten, Vertrag und natives Modul

- [x] 1.1 `expo-brightness` und `expo-file-system` per `npx expo install` aufnehmen (Dateiauswahl aus `expo-file-system`, kein `expo-document-picker`); `WRITE_SETTINGS` über `android.blockedPermissions` in `app.json` sperren; prüfen: `npm ls` ohne Fehler, Pakete ohne Google-/Firebase-Abhängigkeit
- [x] 1.2 Beschreibung des Schemas `Bildausschnitt` in `api-contract.yaml` um Einheit (PDF-Punkte, Kanten, Ursprung oben links, 0/0/0/0 = nicht gepflegt) ergänzen; prüfen mit `node tools/contract-codegen/src/generate.mjs` ohne Typänderung
- [x] 1.3 Lokales Expo-Modul `app/modules/ticket-pdf` (Kotlin `PdfRenderer`, Swift PDFKit, TS-Schnittstelle `renderFirstPage`); prüfen: Android-Debug-Build kompiliert das Modul (`gradlew :ticket-pdf:compileDebugKotlin` grün, 2026-12-03; der Swift-Teil ist mangels macOS erst mit der Geräteabnahme 4.3 kompiliert)

## 2. Reine Logik und Ablage

- [x] 2.1 `format.ts`: Formaterkennung an den ersten Bytes (PDF, PNG, JPEG) und Größengrenze; Tests „Import eines Semesterticket-Bilds"
- [x] 2.2 `ausschnitt.ts`: Ausschnitt in Seitenanteile umrechnen, Rückfall auf Gesamtansicht bei Bildimport, fehlendem/0-Ausschnitt, leerer Fläche, Überstand; Tests „Serverseitig gepflegter Bildausschnitt", „Vollständige Anzeige bei unerwartetem Fahrausweis-Aufbau"
- [x] 2.3 `zoom.ts`: Zoom- und Verschiebegrenzen, Doppeltipp, Schaltflächenschritte; Tests „Zoom- und verschiebbare Ticketanzeige"
- [x] 2.4 `ticketAblage.ts`: AES-GCM-Block in `ticket.bin`, Schlüssel im Secure Store, Ersetzen über `.neu` + Umbenennen, Löschen von Datei und Schlüssel, Lesefehler als Fehler statt still; Tests „Lokale Speicherung des importierten Tickets", „Verschlüsselte Ablage des Tickets", „Import eines Semesterticket-Bilds" (Ersetzen ohne Verlust)
- [x] 2.5 `ticketImport.ts`: Dateiauswahl → Formatprüfung → Rendern bzw. Bild übernehmen → Ablage; Klartext-Zwischendateien im `finally` gelöscht; Tests „Import eines Semesterticket-Bilds" (PDF, Bild, Formatfehler, Abbruch)

## 3. Oberfläche

- [x] 3.1 Einstellung `ticketBrightness` (Vorgabe an) mit Hook und Schalter im `SettingsScreen`; Test „Erhöhte Bildschirmhelligkeit in der Ticketansicht"
- [x] 3.2 `useTicketHelligkeit`: erhöhen bei Fokus und aktiver App, zurücksetzen bei Verlassen, Hintergrund, Abbau; Tests „Erhöhte Bildschirmhelligkeit bei der Anzeige"
- [x] 3.3 `TicketScreen` hinter `RequiresConsent`: Leerzustand mit Import, Ladezustand, Anzeige mit Ausschnitt/Gesamt-Umschalter, Zoom-Schaltflächen, Ersetzen, Löschen mit `ConfirmDialog`, Lesefehler-Zustand, Web-Hinweis; Komponententests „Import eines Semesterticket-Bilds", „Löschen des hinterlegten Tickets", „Umschalten zwischen Ausschnitt und Gesamtdokument", „Serverseitig gepflegter Bildausschnitt"
- [x] 3.4 Hinweis zur Einheit des Ausschnitts im `StammdatenScreen`; bestehende Tests grün
- [x] 3.5 Texte de/en; `parity.test.ts` grün
- [x] 3.6 Bestehenden Schnellzugriffstest um den Requirement-Titel „Betriebssystem-Schnellzugriff auf die Ticketansicht" ergänzen; `quickActions.test.ts` grün

## 4. Prüfungen und Abschluss

- [x] 4.1 `npx expo prebuild --platform android --no-install`; Änderungen an `app/android/` prüfen und mit aufnehmen
- [ ] 4.2 `npx jest`, `npx tsc --noEmit` (nach contract-codegen), `npm run lint`, `node tools/spec-check/src/cli.js`, `openspec validate semesterticket` grün
- [ ] 4.3 Geräteabnahme Android und iOS mit einem echten Ticket-PDF: Import, Neustart, Ausschnitt nach Ausmessen und Pflege in der Verwaltung, Zoom, Helligkeit inkl. Hintergrund/Rückkehr, Löschen, Schnellzugriff (Prüfprotokoll unter `specs/pruefprotokolle/`)
