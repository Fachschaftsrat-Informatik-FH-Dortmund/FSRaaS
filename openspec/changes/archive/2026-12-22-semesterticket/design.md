## Context

Siehe `proposal.md` — Why. Ausgangslage im Code:

- `app/app/(tabs)/more/ticket.tsx` → `TicketScreen` zeigt „Kommt bald". Der
  Schnellzugriff (`app/src/navigation/quickActions.ts`) und der Eintrag unter
  „Mehr" → „Mein Studium" existieren bereits.
- `GET /stammdaten` liefert `ticketBildausschnitt` (`links/oben/rechts/unten`,
  Ganzzahlen). Gepflegt in `StammdatenScreen.tsx`, Backend-Vorgabe 0/0/0/0.
  Eine Einheit ist nirgends festgelegt.
- Gesicherter Systemspeicher: `expo-secure-store` (bereits für das
  Sitzungsmerkmal, `app/src/auth/tokenStore.ts`). AES-GCM liefert das bereits
  installierte `expo-crypto` 57 (`aesEncryptAsync`/`aesDecryptAsync`, nativ
  auf Android und iOS).
- Zustimmungs-Gate: `RequiresConsent` (`app/src/consent/`). SHELL-F-030 zählt
  das Ticket nicht zu den Basisfunktionen.
- Keine Reanimated-Abhängigkeit; `react-native-gesture-handler` ist vorhanden.

## Goals / Non-Goals

**Goals:**
- Ticket vollständig offline, nur auf dem Gerät, verschlüsselt im Ruhezustand.
- Keine neue Fremdbibliothek mit nativem Code außer Expo-eigenen Modulen;
  PDF-Rendern über Betriebssystemfunktionen.
- Logik (Ausschnitt, Formatprüfung, Zoom-Grenzen, Ablage) als reine bzw.
  gemockt testbare Module, die Ansicht dünn.

**Non-Goals:**
- Mehrseitige Tickets, Anzeige weiterer PDF-Seiten.
- Automatische Erkennung des Ticketbereichs aus dem Bildinhalt (wie
  `TicketUtil.calculateTicketRect` der Android-Alt-App) — der gepflegte
  Ausschnitt plus Umschalter reicht und ist vorhersagbar.
- Ticket im Web-Export.

## Decisions

### 1. Import über die Systemdateiauswahl (`expo-file-system`)

`File.pickFileAsync({ mimeTypes: ['application/pdf', 'image/png',
'image/jpeg'] })` aus `expo-file-system`, das ohnehin im Projekt liegt. Android
nutzt das Storage Access Framework (`ACTION_OPEN_DOCUMENT`), iOS
`UIDocumentPickerViewController`.

- **Keine Speicherberechtigung** (`READ_EXTERNAL_STORAGE`/`READ_MEDIA_IMAGES`)
  nötig: Die Auswahl gewährt Zugriff nur auf die gewählte Datei. Das ist
  zugleich die datenschutzfreundlichste Variante (keine Mediathek-Freigabe).
- Verworfen: `expo-document-picker` — leistet dasselbe, wäre aber eine
  zusätzliche Abhängigkeit. Ebenso verworfen: `expo-image-picker` — verlangt
  je nach Plattform eine Mediathek-Freigabe und deckt PDF nicht ab; das Ticket
  liegt meist als PDF vor.
- Das Format wird nicht dem gemeldeten MIME-Typ geglaubt, sondern an den
  ersten Bytes erkannt (`%PDF-`, PNG-Signatur, JPEG `FF D8 FF`) — wie
  `TicketUtil.isPdf` der Android-Alt-App. Eine umbenannte Datei führt so zur
  Formatfehlermeldung statt zu einem Absturz im Renderer.
- Obergrenze 20 MB je Datei; größere Dateien gelten als nicht lesbar
  (Fehlermeldung). Tickets haben wenige hundert kB.

### 2. PDF-Rendern über ein lokales Expo-Modul `app/modules/ticket-pdf`

Eine Funktion `renderFirstPage(fileUri, targetWidthPx)` →
`{ uri, widthPx, heightPx, pageWidthPt, pageHeightPt }`. Android:
`android.graphics.pdf.PdfRenderer` (Plattform seit API 21), weißer Hintergrund,
`RENDER_MODE_FOR_DISPLAY`, Ausgabe PNG in das Cache-Verzeichnis der App. iOS:
PDFKit (`PDFDocument`/`PDFPage.thumbnail`), ebenso PNG.

- Zielbreite 2000 px (rund 240 dpi bei A4): genug Reserve, damit der
  Aztec-/QR-Code im Ausschnitt nach Zoom noch scharf ist; Bitmap ~22 MB im
  Speicher, unkritisch.
- Expo-Autolinking findet Module unter `app/modules/` ohne Eintrag in
  `package.json`; Prebuild verändert `app/android/` dadurch nicht.
- **F-Droid (NFR-N-170/210):** Kein Fremdcode, nur Betriebssystem-APIs,
  reproduzierbar aus Quelltext. Verworfen: `react-native-pdf` (bringt
  PdfiumAndroid als native Binärbibliothek mit), `react-native-pdf-thumbnail`
  (rendert in Seitenpunkten 1:1, zu niedrig für den Code; zusätzliche
  Fremdpflege).
- Das gerenderte PNG und die kopierte Originaldatei liegen nur kurz
  unverschlüsselt im App-eigenen Cache; die Importfunktion löscht beide in
  jedem Fall (`finally`), auch bei Fehler. Unter iOS legt die Dateiauswahl
  (`asCopy`) zusätzlich eine Kopie im App-eigenen `tmp` an; auch die wird nach
  dem Import gelöscht. Unter Android ist die gewählte Datei das Original der
  Nutzerin (`content://`) und bleibt unangetastet.
- Bildmaße eines PNG/JPEG werden aus dem Dateikopf gelesen (IHDR bzw.
  SOF-Segment), ohne das Bild zu dekodieren.

### 3. Verschlüsselte Ablage: eine Datei, ein Schlüssel

- Schlüssel: AES-256, beim ersten Import erzeugt, Base64 in
  `expo-secure-store` (`fb4.ticket.key`, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, d. h.
  ohne iCloud-Schlüsselbund-Synchronisierung und nicht in Geräte-Backups
  übertragbar). Android: Keystore-gestützt.
- Nutzdaten: ein JSON-Dokument `{ fassung: 1, art: 'pdf'|'bild', mime,
  bildBase64, breitePx, hoehePx, seiteBreitePt?, seiteHoehePt?,
  importiertAm }`, als Ganzes mit AES-GCM verschlüsselt (Authentifizierung
  erkennt Manipulation oder Beschädigung), abgelegt als `ticket.bin` im
  Dokumentenverzeichnis der App (DATA-F-170). Alle Metadaten liegen mit im
  verschlüsselten Block — auch der Importzeitpunkt verrät nichts im Klartext.
- Ersetzen ohne Verlust: neuer Block nach `ticket.bin.neu`, danach
  Umbenennen über die alte Datei. Erst dann gilt der Import als gelungen. Bei
  vollem Speicher scheitert schon das Schreiben der `.neu`-Datei; das alte
  Ticket bleibt unberührt.
- Verworfen: das ganze Bild direkt in `expo-secure-store` — Keychain/Keystore
  sind für kurze Geheimnisse gedacht; Android warnt ab 2 kB.
- Entschlüsselt wird nur in den Arbeitsspeicher; das Bild geht als
  `data:`-URI an `<Image>`, es entsteht keine Klartextdatei.
- Ein nicht entschlüsselbarer Block (Schlüssel fehlt nach
  Geräte-Wiederherstellung, Datei beschädigt) wird nicht still verworfen
  (SEC-F-060): Die Ansicht meldet „Ticket konnte nicht gelesen werden" und
  bietet Löschen und Neu-Importieren an.
- Löschen entfernt Datei und Schlüssel. Die Ablage exportiert dafür eine
  Funktion, die „Alle lokalen Daten löschen" (DATA-F-160, Schritt 10)
  aufruft.

### 4. Ausschnitt in PDF-Punkten, angewendet zur Anzeigezeit

Die vier Werte von `Bildausschnitt` sind Kanten in PDF-Punkten (1/72 Zoll)
auf der ersten Seite, Ursprung oben links. Diese Einheit hängt weder an der
Renderauflösung noch am Gerät und lässt sich mit jedem PDF-Werkzeug ausmessen.
Der Vertrag bekommt diese Beschreibung (nur `description`, kein Typwechsel).

Eine reine Funktion bildet `(Ticket-Metadaten, Ausschnitt) →
{ modus: 'ausschnitt', x, y, b, h } | { modus: 'gesamt', grund }` in
Seitenanteilen (0…1). `gesamt`, wenn: Bildimport, Ausschnitt fehlt oder
0/0/0/0, `rechts ≤ links` oder `unten ≤ oben`, irgendeine Kante außerhalb von
`[0, Seitenmaß]`. Die Anzeige beschneidet per `overflow: hidden` und
verschobenem `<Image>`; das gespeicherte Bild bleibt immer die ganze Seite.

- Dass der Ausschnitt erst bei der Anzeige wirkt, erfüllt „Geänderter
  Ausschnitt bei bereits importiertem Ticket" und macht den Umschalter
  „Ganzes Dokument" (ADDED-Requirement) trivial.
- Ausschnitt-Quelle: `GET /stammdaten` über React Query mit der
  Stammdaten-Gültigkeitsdauer und dem persistierten Zwischenspeicher. Ohne
  Netz und ohne Zwischenspeicher fehlt der Ausschnitt → Gesamtansicht; das
  Ticket selbst bleibt voll offline nutzbar (ARCH-F-100). Kein Ladekreisel
  vor dem Ticket: Das Ticket erscheint sofort, der Ausschnitt greift, sobald
  er da ist.
- Umrechnung des Altwerts: Die Android-Alt-App führte `[161, 148, 555, 350]`
  als `[x, y, Breite, Höhe]` in einem Raster von 1358 × 1920 px für A4. In
  PDF-Punkten ergibt das etwa links 71, oben 65, rechts 314, unten 218. Das
  ist nur ein Startwert für die Pflege; ob er auf das aktuelle
  Deutschlandsemesterticket passt, zeigt erst die Geräteabnahme mit einem
  echten Ticket. Der Admin-Bildschirm bekommt einen Hinweis zur Einheit.
- Verworfen: Promille der Seitenbreite/-höhe — passt immer auf die Seite und
  verliert damit den einzigen automatisch prüfbaren Hinweis auf einen
  geänderten Seitenaufbau (anderes Seitenformat).

### 5. Helligkeit über `expo-brightness`, nur Fensterhelligkeit

- Android: `setBrightnessAsync(1)` setzt die Helligkeit des App-Fensters
  (`WindowManager.LayoutParams.screenBrightness`), nicht die Systemeinstellung;
  zurück über `restoreSystemBrightnessAsync()` (Fenster folgt wieder dem
  System). Das braucht keine Berechtigung. `expo-brightness` deklariert für
  seine System-API `android.permission.WRITE_SETTINGS`; die wird über
  `android.blockedPermissions` in `app.json` aus dem Manifest entfernt —
  eine nicht benötigte Sonderberechtigung wäre in Play-Store-Prüfung und
  F-Droid-Antifeature-Liste nur Ballast.
- iOS: Die Bildschirmhelligkeit ist systemweit. Vor dem Erhöhen wird der
  aktuelle Wert gelesen und beim Verlassen, beim Wechsel in den Hintergrund
  und beim Abbau der Ansicht zurückgeschrieben.
- Steuerung: ein Hook in der Ticketansicht, ausgelöst über
  `useFocusEffect` (Ansicht im Vordergrund des Stacks) und `AppState`
  (`active` ↔ sonst). Erhöht wird nur, wenn ein Ticket angezeigt wird und die
  Einstellung aktiv ist.
- Einstellung `ticketBrightness` (Vorgabe: an, wie in der Alt-App) in der
  bestehenden Schlüssel-Wert-Ablage; Schalter im Einstellungsbildschirm
  (SET-F-050).
- Barrierefreiheit: Die Erhöhung ist abschaltbar; sie ändert keine
  Systemeinstellung dauerhaft.

### 6. Zoom über `PanResponder` aus React Native, ohne Zusatzbibliothek

Pinch (zwei Finger), Verschieben (ein Finger, nur vergrößert) und Doppeltipp
über den `PanResponder` aus React Native selbst; die Ansicht (Zoom,
Verschiebung) ist gewöhnlicher Komponentenzustand und wirkt als
`transform` auf den Ausschnittsrahmen. Die Grenzen (Zoom 1…6, Verschiebung
höchstens bis zum Bildrand, Doppeltipp 1 ↔ 2,5, Schaltflächenschritt ×1,5)
sind reine Funktionen in `zoom.ts`, getestet. Schaltflächen „Verkleinern",
„Zoom zurücksetzen", „Vergrößern" als gestenfreier Weg.

- Verworfen: `react-native-gesture-handler` mit `Animated` — die Bibliothek
  liegt zwar im Projekt, wird aber nirgends genutzt und bräuchte eine
  `GestureHandlerRootView` und eigene Jest-Einrichtung. Reanimated nur dafür
  einzuführen lohnt ebenfalls nicht; ein Standbild braucht keine
  120-Hz-Animation.
- Ein Wechsel zwischen Ausschnitt und Gesamtdokument oder ein neues Ticket
  setzt den Zoom über einen neuen `key` der Bildkomponente zurück.
- Das Ticket liegt auf theme-unabhängig weißem Grund (`TICKET_PAPIER`): Ein
  Code auf dunklem Grund scannen Kontrollgeräte schlecht.

### 7. Zustimmungs-Gate, Web

- `TicketScreen` liegt in `RequiresConsent`. Wer per Schnellzugriff kommt und
  noch nicht zugestimmt hat, sieht Grund und Zustimmungsknopf und danach
  direkt das Ticket (SHELL-F-110).
- Web-Export: Hinweis „Nur in der App verfügbar"; der Bereich nutzt dort weder
  Dateiauswahl noch Ablage.

### Store-, F-Droid- und Barrierefreiheitsauflagen

| Auflage | Wirkung in diesem Change |
|---|---|
| F-Droid, keine proprietären Abhängigkeiten (NFR-N-170/210) | Nur Expo-Module (MIT) und eigener Modulcode auf Betriebssystem-APIs; kein Pdfium-Binärblob |
| Android-Berechtigungen | Keine neue Laufzeitberechtigung; `WRITE_SETTINGS` ausdrücklich blockiert |
| Play Data Safety / App-Store-Datenschutzangaben | Ticket wird nicht erhoben im Sinne der Stores (verlässt das Gerät nie); in Schritt 10 so anzugeben |
| Barrierefreiheit (UX) | Gestenfreie Zoom-Schaltflächen; Helligkeit abschaltbar; Bild mit Beschriftung für Bildschirmleser; Schaltflächen ≥ 44 dp |

## Risks / Trade-offs

- [Nativer Modulcode ohne Gerätetest in diesem Change] → Android-Build im
  Rahmen des Changes kompilieren; Geräteabnahme auf Android und iOS als
  offene Aufgabe in `tasks.md`, Change bleibt bis dahin unarchiviert.
- [Startwert des Ausschnitts passt nicht auf das aktuelle Ticket-Layout] →
  Vorgabe bleibt 0/0/0/0 (Gesamtansicht); der Wert wird erst nach Ausmessen
  eines echten Tickets in der Verwaltung gepflegt.
- [Schlüssel geht verloren (Neuinstallation, Gerätewechsel)] → bewusst: Das
  Ticket ist nicht übertragbar. Meldung und Neuimport; DATA-F-140 weist beim
  Erststart ohnehin auf den Neuimport hin.
- [iOS: App wird im Hintergrund beendet, bevor die Helligkeit zurückgesetzt
  ist] → Zurücksetzen bereits beim Übergang `active → inactive`, nicht erst
  bei `background`.
- [Große Bilddatei als `data:`-URI] → Obergrenze 20 MB beim Import.

## Migration Plan

Keine Datenmigration: Die neue App übernimmt kein Ticket aus den Alt-Apps
(DATA-F-140). Rückbau durch Zurücksetzen des Commits; eine verbliebene
`ticket.bin` ist ohne Code wertlos und entfällt mit der Deinstallation.
