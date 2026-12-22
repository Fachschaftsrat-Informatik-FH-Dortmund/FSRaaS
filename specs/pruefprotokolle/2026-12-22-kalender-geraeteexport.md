---
status: final
version: 0.1.0
owner: FSR FB4
last_reviewed: 2026-12-22
---

# Prüfprotokoll — Übertragung in den Gerätekalender

Datum: 2026-12-22
Prüfer: Umsetzung (Claude Code, am Emulator)
Grundlage: Requirements „Kalenderexport in Gerätekalender" und „Gleichrangiger
Datei-Export und Verhalten bei verweigerter Berechtigung" (Capability `schedule`).
Umgebung: Debug-Build, Android-Emulator mit API 37, Gerätezeitzone GMT, drei
lokale Testkalender (zwei beschreibbar, einer nur lesbar), Plan aus einer
wöchentlichen Veranstaltung mit einem deaktivierten Vorkommen, einem
wöchentlichen eigenen Termin und einer Prüfung.

| Schritt | Ergebnis |
|---|---|
| Berechtigung ablehnen | Hinweis, Weg in die Systemeinstellungen und Datei-Export werden angeboten; die Systemeinstellungen öffnen sich |
| Berechtigung erteilen | Nur die beiden beschreibbaren Kalender stehen zur Wahl |
| Übertragen, 22.12.2026 bis 28.02.2027 | Alle Vorkommen in Ortszeit Europe/Berlin vorhanden, genau das deaktivierte am 13.01.2027 fehlt (nach Behebung des Befunds) |
| Erneut übertragen | Vorherige Einträge samt ganzer Serien entfernt, neue vorhanden |
| Eintrag vorher im Kalender umbenannt | Bleibt stehen, die App nennt einen nicht ersetzten Eintrag |
| Als Kalenderdatei exportieren | Teilen-Blatt öffnet sich mit `stundenplan.ics` |

## Befund und Behebung

`expo-calendar` 57.0.7 schreibt eine begrenzte Serie unter Android mit `DTEND`
statt `DURATION`. Android trug dadurch das Ende des ersten Termins als Ende der
Serie ein; von drei Wochen war nur die erste zu sehen. Die App legt Serien unter
Android jetzt ohne Ende an und trägt die Zahl der Wochen danach ein.

## Nicht geprüft

iOS, ein echtes Gerät und ein Kalender mit Konto (Google, iCloud).
