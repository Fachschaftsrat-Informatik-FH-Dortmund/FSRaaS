## Context

Alle fünf Korrekturen liegen in `app/src/areas/schedule`. Gespeicherte Daten
ändern ihr Format nicht.

## Goals / Non-Goals

**Goals:** Je Fehler der kleinste Eingriff, vorhandene Funktionen nutzen.

**Non-Goals:** siehe `proposal.md`.

## Decisions

### D1 — Modulvergleich beim Ersetzen

Das Modul kommt aus der Einblendung (`modulKey`), die Planeinträge aus
`planEintraegeFuerModul` wie bei Modulauswahl und Planungsmodus.

### D2 — Gespeicherten Eintrag zurückholen

Beim Anwählen wird zuerst unter den entfernten Einträgen gesucht und die
Kennung aus der Entfernungsliste genommen. Neue Vermerke eines gespeicherten
Eintrags wirken wie die seiner Partner erst beim Sichern.

### D3 — Wann der erste Stand gemerkt wird

Nur aus der Primärquelle, ohne gemeldeten Fehler und nicht aus leerer Liste.
Eine zwischengespeicherte Liste eines früheren erfolgreichen Abrufs zählt.

### D4 — Übriger Plan als Bezugsgröße

Kennzeichnung, Vermerke und Vorschlag nutzen dieselbe Menge: Planeinträge
außerhalb der betrachteten Module ohne Prüfungen. Abgelaufene Einträge
(`gueltigBis` vor heute) zählen nicht, weil die Wochenansicht sie in keiner
kommenden Woche zeigt. Die Deaktivierung wertet `istAktiv` aus.

### D5 — Überschneidende Gültigkeitszeiträume

Die bisher nur für Prüfungen geltende Regel in `konflikt.ts` gilt für alle
Terminpaare. Damit folgen Termindetail und Wochenansicht derselben Regel.

## Risks / Trade-offs

- D5 prüft die Überschneidung der Zeiträume, nicht, ob der gemeinsame Abschnitt
  den Wochentag enthält.
- D4 prüft den Zeitraum des Kandidaten nicht gegen den des eigenen Termins: Ein
  künftiger einmaliger Termin kennzeichnet den wöchentlichen Kandidaten.
