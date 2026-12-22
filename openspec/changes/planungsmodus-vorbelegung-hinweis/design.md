## Context

Anlass ist Issue #122 (Testbefund vom 2026-09-22). Die Logik für die automatische Vorbelegung eindeutiger Slots liegt bereits in `PlanungScreen.tsx` (Einmal-Effekt beim Laden der relevanten Module mit `vorbelegteSlots(...)`).

## Goals / Non-Goals

**Goals:**
- Sichtbarer, nicht blockierender Hinweis direkt über dem Planungsbereich, wenn beim Öffnen mindestens ein Slot automatisch vorbelegt wurde.
- Nennung von Anzahl und fachlichem Grund (einziger Termin für die Veranstaltungsart), zweisprachig (DE/EN) und schließbar (≥ 44×44 dp, `UX-N-020`).
- Verwerfen des Zwischenstands blendet den Hinweis ebenfalls aus.

**Non-Goals:**
- Kein modales Pop-up (`ConfirmDialog`), da der Hinweis keine Entscheidung vor einer Aktion verlangt (Abgrenzung aus `bestaetigung-als-popup`).
- Keine dauerhafte Persistenz des Hinweises über Sitzungen hinweg (`IntroHint` gilt nur einmalig pro Bereich; dieser Hinweis bezieht sich auf die konkrete automatische Auswahl dieser Sitzung).

## Decisions

**1. Schließbarer Inline-Hinweis in `PlanungScreen.tsx` statt `ConfirmDialog` oder `IntroHint`.**
Ein `Modal` würde die Bedienung nach jedem Öffnen blockieren; `IntroHint` merkt sich nur einen einmaligen App-Hinweis. Ein sitzungslokaler Zähler (`vorbelegtHinweisAnzahl`) erscheint exakt dann, wenn `vorbelegbar.length > 0`, und verschwindet beim Tippen auf Schließen oder beim Verwerfen des Zwischenstands.

## Risks / Trade-offs

- Keine; bestehende Vorbelegungslogik bleibt unverändert.
