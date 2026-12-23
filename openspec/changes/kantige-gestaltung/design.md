## Context

Recherche vom 2026-12-23 zu Merkmalen, an denen generierte Oberflächen erkannt werden:
gleicher Radius, Rahmen und Schatten auf allem, verschachtelte Karten, Pillen und
Statuspunkte ohne Aussage, Emojis statt Symbole, Überschriften in grauen
Großbuchstaben, einheitliche Abstände ohne Rangfolge, fehlende Leer- und
Fehlerzustände (supercharge.design, yage.ai, world.hey.com/kostac, dev.to). Die
Quellen warnen zugleich, dass bloße Verbote in die nächste Gleichförmigkeit führen.

## Goals / Non-Goals

**Goals:** eine eigene, begründete Linie; bessere Lesbarkeit; ein Ort je Regel.
**Non-Goals:** neue Funktionen, neue Navigation, eigene Schriftart (siehe unten).

## Decisions

1. **Positives Vorbild Aushangfahrplan** statt Verbotsliste. Er zeigt Zeiten, Orte und
   Preise auf engem Raum: kräftige Linien gliedern, Zahlen stehen untereinander, Farbe
   hat eine Bedeutung. Das passt zu Stundenplan, Speiseplan und Raumsuche.
2. **Gerade Ecken über `RADIUS`** (Fläche 0, Bedienelement 2). Ein Test verbietet
   abweichende Werte.
3. **Dunkle Schrift auf `#FF6600`** (6,2:1 statt 2,9:1). Die Markenfarbe bleibt; als
   Schrift auf hellem Grund dient `#B84300`.
4. **Aktiver Tab als Akzentfläche** auf Android und im Web, weil orange Schrift in der
   Größe der Tab-Beschriftung nicht lesbar wäre. iOS behält die Systemleiste.
5. **Symbolzuordnung in `ui/AppSymbol.tsx`**, damit eine Bedeutung überall dasselbe
   Zeichen trägt. Symbole sind für Vorleser ausgeblendet, daneben steht Text.
6. **Systemschrift bleibt.** Eine eigene Schriftart gäbe mehr Charakter, bringt aber
   eine weitere Abhängigkeit und Lizenz mit. Offen für später.

## Risks / Trade-offs

- Rahmenlose Listen brauchen klare Linien, sonst verschwimmen Einträge.
- Tests, die Emojis als Text suchten, mussten angepasst werden.
- Die Wirkung auf echten Geräten prüft die Sammel-Geräteabnahme (Issue #167).
