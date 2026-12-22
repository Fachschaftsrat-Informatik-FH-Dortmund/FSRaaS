## Context

Issue #62, Stand 2026-11-26. Die Wochenansicht filtert erst nach Wochentag, dann nach Gültigkeitszeitraum (`wochenansicht.ts`).

## Decisions

**1. Eine Ableitung `wochentagEigenerTermin` in `planStore.ts`.** Editor, Termindetail und Laden nutzen sie. Die Korrektur beim Laden greift nur bei einmaligen eigenen Terminen mit einem Zeitraum von genau einem Tag; geschrieben wird sie mit dem nächsten Speichern.

**2. `ui/SchlussZeile.tsx` trägt Zeile und Symbole.** Schlüsse der App: Feiertag, Alternative, nicht gewählt, andere Gruppe, Konflikt, läuft gerade, im Planungsmodus zusätzlich Planungsstand und Zeitfenster. „Eigener Termin" und „Deaktiviert" stammen von der Nutzerin und bleiben in einer eigenen Textzeile.

**3. Nur Symbole in zu kleinen Kacheln.** Ab drei Spalten oder unterhalb der Höhe für Zeit, zweizeiligen Titel und die übrigen Zeilen stehen die Symbole neben der Uhrzeit, ohne zusätzliche Zeile.

**4. Frühe Ansichtseinstellungen als Teiländerung merken.** Vor dem Ladeende wird nicht geschrieben; nach dem Laden gilt gespeicherter Stand plus Änderung. Eine bloße Sperre gegen das Überschreiben würde die übrigen gespeicherten Werte durch Vorgaben ersetzen.

## Risks / Trade-offs

- Wird die App zwischen früher Änderung und Ladeende beendet, ist die Änderung verloren. Das Zeitfenster ist sehr kurz.
