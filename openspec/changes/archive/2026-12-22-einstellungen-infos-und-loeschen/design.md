## Context

Viele Module halten einen Stand im Arbeitsspeicher und schreiben ihn bei der
nächsten Änderung zurück. Ein Löschen allein auf der Platte hielte deshalb nicht.

## Goals / Non-Goals

**Goals:** Nach „Alle lokalen Daten löschen" ist nichts Persönliches mehr in der
App; ein Teilfehler wird benannt; Lizenzliste ohne Handpflege.

**Non-Goals:** siehe `proposal.md`.

## Decisions

### D1 — Neustart der JavaScript-Laufzeit statt Einzelrücksetzungen

`reloadAppAsync` aus `expo` startet die Laufzeit auch im Release-Build neu
(Android `ReactHost.reload`, iOS Reload-Kommando). Damit entfallen alle Stände im
Arbeitsspeicher an einer Stelle. Vorher setzt `storage/loeschsperre.ts` eine
Sperre, die Schlüssel-Wert-Ablage, Query-Persister, Sitzungsablage und
Ticketablage beachten. Unter Android tut der Aufruf ohne `ReactActivity` nichts;
die Meldung „schließe die App und öffne sie erneut" bleibt dann stehen.

### D2 — Speicherorte

| Speicherort | Inhalt | Wie gelöscht |
|---|---|---|
| `ticket.bin`, `ticket.bin.neu` (Dokumentenverzeichnis), SecureStore `fb4.ticket.key` | Semesterticket | `ticketLoeschen()` |
| Cache-Verzeichnis, Dateien der obersten Ebene | Zwischendateien des Ticket-Imports und Renderns | jede Datei einzeln |
| SecureStore `fb4.session` (Web: `localStorage`) | Anmeldung | `clearSession()`, am Ende zusätzlich die vorhandene Abmeldung |
| AsyncStorage, Präfix `fb4:` | Stundenplan, Prüfungen, Einstellungen, Einwilligung, angepinnte News, Favoriten, Unverträglichkeiten, eigene Meldungen, Query-Cache samt Schreibwarteschlange | `clearAll()` |
| Query- und Mutationscache im Arbeitsspeicher | Fremddaten, wartende Schreibvorgänge | `getMutationCache().clear()`, `clear()`, `removeClient()` |
| Angezeigte lokale Benachrichtigungen (notifee) | Gerichtsnamen | `cancelAllNotifications()` |
| Hintergrundaufgabe Lieblingsgericht | Registrierung beim Betriebssystem | abgemeldet |
| Kurzbefehle (Quick Actions) | feste Ziele, nichts Persönliches | bleiben |
| Arbeitsspeicher (u. a. Matrikelnummer, sie wird nicht gespeichert) | Stände der Module | Neustart |

Reihenfolge: wie in der Tabelle, Sensibelstes zuerst. Die serverseitige
Abmeldung steht am Ende, weil sie den Browser öffnet und warten kann.

Nicht erfasst: Cookies des Systembrowsers aus der Anmeldung, Sicherungen des
Betriebssystems, Unterverzeichnisse des Cache-Verzeichnisses.

### D3 — Neue SecureStore-Schlüssel

Alle Namen stehen in `storage/secureSchluessel.ts`. Ein Test lässt
`setItemAsync` nur mit einem dieser Namen zu, ein zweiter legt jeden an und
verlangt nach dem Löschen eine leere Ablage.

### D4 — Lizenzliste

`app/scripts/lizenzen.mjs` liest `package-lock.json` und `node_modules`
(Einträge ohne `dev`), fasst je Paketname zusammen und speichert gleiche
Lizenztexte einmal. Der Test vergleicht nur die Paketnamen; Fassungssprünge
(Dependabot) machen ihn nicht rot. Angezeigt wird deshalb keine Fassung. Die
Datei wird erst beim Öffnen der Unterseite ausgewertet. Native Bibliotheken, die
erst Gradle oder CocoaPods hinzufügen, fehlen; die Seite sagt das.

### D5 — Version aus dem Build

`expo-application` (`nativeApplicationVersion`, `nativeBuildVersion`);
`expo-constants` liefert in SDK 57 nur noch die Werte aus der App-Konfiguration
verlässlich.

### D6 — Links

Abruf über `GET /stammdaten` wie in den übrigen Bereichen, Rückfall auf den
mitgelieferten Ausgangsbestand. Solange der keine Links enthält, erscheint ohne
Netz und ohne Zwischenspeicher der Offline-Zustand, nicht „keine Links".
