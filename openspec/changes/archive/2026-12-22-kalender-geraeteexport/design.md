## Context

Der Datei-Export steht. Auswahl und Zeitlogik liegen in `ics.ts`. iOS kennt
seit Version 17 einen reinen Schreibzugriff, der die Liste der Kalender nicht
hergibt; Android verlangt für die Liste `READ_CALENDAR`.

## Goals / Non-Goals

Siehe `proposal.md`.

## Decisions

1. **Eine Auswahl für beide Wege.** `sammleTermine` bestimmt den Inhalt,
   `erzeugeIcs` und `kalenderEreignisse` formen ihn nur um.
2. **Serie mit Zahl der Vorkommen** (`COUNT`) statt Enddatum. Das vermeidet die
   Umrechnung des Enddatums je Plattform. Zeitzone `Europe/Berlin`. Unter
   Android legt die App die Serie zuerst ohne Ende an und trägt die Zahl danach
   ein: `expo-calendar` 57 schreibt eine begrenzte Serie sonst mit `DTEND` statt
   `DURATION`, und Android zeigt spätere Wochen nicht an (am Emulator mit
   API 37 festgestellt, 2026-12-22).
3. **Ein deaktiviertes Vorkommen teilt die Serie.** Ein einzelnes Vorkommen zu
   löschen, scheitert in `expo-calendar` 57 unter Android an der Umwandlung des
   Datums.
4. **Ersetzen über gespeicherte Kennungen.** Die App merkt sich Kennung, Titel,
   Ort und Beginn der angelegten Einträge (`kalenderUebertragung`). Entfernt
   wird nur, was noch genauso aussieht: Android kann eine Kennung neu vergeben,
   und eine Änderung der Nutzerin soll nicht verloren gehen. Vorbelegt ist
   Ersetzen, weil sonst jede erneute Übertragung alles verdoppelt.
5. **Erst anlegen, dann entfernen.** Scheitert das Anlegen, wird das Angelegte
   zurückgenommen, die vorherige Übertragung bleibt.
6. **Berechtigungstexte** stehen in `app.json` und sind in `Info.plist` und
   `AndroidManifest.xml` nachgetragen. `Podfile.lock` entsteht beim nächsten
   `pod install` auf einem Mac.
7. **Tabellen in `security-and-privacy` und `data-and-storage`** werden im selben
   Merge direkt geändert: Sie sind keine Requirements.

## Risks / Trade-offs

- iOS kann Kennungen nach einem vollständigen Abgleich neu vergeben. Dann findet
  die App alte Einträge nicht wieder; sie nennt deren Zahl.
- Hat die Nutzerin nur einzelne Wochen einer Serie geändert, gehen diese
  Änderungen beim Ersetzen verloren. Der Schalter weist darauf hin.
