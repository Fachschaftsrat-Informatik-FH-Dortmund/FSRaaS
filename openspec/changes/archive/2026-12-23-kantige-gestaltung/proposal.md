## Why

Beim Durchspielen der App am 2026-12-23 fiel auf, dass sie wie eine beliebige
generierte Oberfläche aussieht: runde Karten für alles, Emojis als Symbole, graue
Überschriften in Großbuchstaben, mittig gesetzte Leerzustände. Dazu kamen echte
Bedienmängel: Weiße Schrift auf Orange erreicht nur einen Kontrast von 2,9:1,
Platzhalter sehen aus wie eingegebene Werte, und Schalterzeilen reagieren nur auf
den Schalter selbst.

## What Changes

- Gestaltungslinie „Aushangfahrplan": gerade Ecken, Linien statt Karten, keine
  Schatten und Verläufe, linksbündige Zustandsmeldungen.
- Ein Symbolsatz (Ionicons, `-sharp`-Reihe) ersetzt alle Emojis und Schriftzeichen.
- Dunkle Schrift auf Orange; orange Schrift auf hellem Grund wird abgedunkelt.
- Eingabefelder, Schalter und Kästchen kommen aus gemeinsamen Bausteinen.
- Mensaplan an Schließtagen: Grund zuerst, dazu ein Sprung zum Wiedereröffnungstag.
- Soest zeigt den eigenen Speiseplan statt den der Galerie; Mensanamen mit Umlauten.
- Tests spielen die wichtigsten Nutzerwege durch die ganze App.
- Die Einrichtung des Stundenplans spricht von „Studiengang" statt von „Endpunkt".

## Capabilities

### New Capabilities

keine

### Modified Capabilities

- `ux-and-theming`: Gestaltungslinie, Symbole, Kontrast, Bedienelemente
- `canteen`: Leerzustand an Schließtagen
- `schedule`: verständliche Bezeichnungen in der Einrichtung
- `quality-and-testing`: durchgespielte Nutzerwege

## Impact

Alle Ansichten der App und der Verwaltung, vor allem Darstellung und Texte. Kein Vertrag.
Eine Migration berichtigt Mensa-Stammdaten. Liquid Glass unter iOS 26 behält seine vorgegebenen Formen.
