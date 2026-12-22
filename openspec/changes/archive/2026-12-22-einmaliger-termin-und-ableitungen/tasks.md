## 1. Wochentag eines einmaligen Eintrags

- [x] 1.1 Ableitung in `planStore.ts`, Korrektur beim Laden.
- [x] 1.2 Editor blendet das Wochentagsfeld aus; Termindetail zieht den Wochentag mit.

## 2. Abgeleitete Angaben

- [x] 2.1 `ui/SchlussZeile.tsx`; Planungsmodus, Wochenansicht und Termindetail nutzen sie.

## 3. Ladewettlauf

- [x] 3.1 `ansichtEinstellungen.ts`: frühe Änderungen an Einstellungen und Ansichtsstand bleiben erhalten.
- [x] 3.2 `planungseinstellungen.ts`: frühe Änderungen gelten auf dem gespeicherten Stand, statt ihn durch Vorgaben zu ersetzen.
- [x] 3.3 Editor behält beim Bearbeiten eines wöchentlichen Termins den gesetzten Gültigkeitszeitraum.

## 4. Prüfung

- [x] 4.1 Tests mit Requirement-Titel im `describe`.
- [x] 4.2 Jest, `typecheck`, `lint`, `spec-check` und `openspec validate` laufen grün.

Die Geräteabnahme läuft gesammelt über Issue #167 (entschieden 2026-12-22).
