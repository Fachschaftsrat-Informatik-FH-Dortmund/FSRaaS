## ADDED Requirements

### Requirement: Kantige Flächen ohne Schmuck

Das System muss Flächen mit geraden Ecken darstellen und Bedienelemente mit höchstens 2 dp Eckenradius. Es darf weder Schatten noch Farbverläufe verwenden und muss Einträge einer Liste durch Linien statt durch einzeln umrandete Karten trennen. Ausgenommen sind Formen mit eigener Bedeutung, etwa die runde Marke einer Einfachauswahl, und die von iOS für Liquid Glass vorgegebenen Formen. Herkunft: Recherche: Merkmale generierter Oberflächen, 2026-12-23.

#### Scenario: Liste mit mehreren Einträgen
- **WHEN** eine Ansicht mehrere gleichartige Einträge untereinander zeigt, etwa Gerichte oder freie Räume
- **THEN** trennt das System sie durch Linien und zeichnet keinen Rahmen mit runden Ecken um jeden Eintrag

#### Scenario: Schaltfläche
- **WHEN** das System eine Schaltfläche darstellt
- **THEN** beträgt ihr Eckenradius höchstens 2 dp

### Requirement: Symbole aus einem Symbolsatz statt Emojis

Das System darf in Oberfläche und Texten keine Emojis und keine Schriftzeichen als Symbole verwenden. Symbole müssen aus dem mitgelieferten Symbolsatz stammen, dem Farbschema folgen und ihre Bedeutung zusätzlich als Text oder Beschriftung tragen. Herkunft: Recherche: Merkmale generierter Oberflächen, 2026-12-23.

#### Scenario: Meldung mit Symbol
- **WHEN** das System einen Fehler-, Sperr- oder Offline-Zustand mit einem Symbol darstellt
- **THEN** stammt das Symbol aus dem Symbolsatz der App und der Zustand steht zusätzlich als Text daneben

### Requirement: Lesbare Schrift in und auf der Akzentfarbe

Schrift und Symbole auf einer Fläche in der Akzentfarbe sowie Schrift in einem Akzentton auf dem Grund müssen in hellem und dunklem Erscheinungsbild ein Kontrastverhältnis von mindestens 4,5:1 erreichen. Herkunft: Recherche: Durchspielen der App, 2026-12-23. Weiß auf `#FF6600` erreichte nur 2,9:1.

#### Scenario: Primäraktion
- **WHEN** das System eine Schaltfläche auf Akzentfläche beschriftet
- **THEN** beträgt der Kontrast der Beschriftung mindestens 4,5:1

### Requirement: Eingabehinweise von Eingaben unterscheidbar

Das System muss den Platzhalter eines leeren Eingabefelds sichtbar gedämpfter darstellen als einen eingegebenen Wert. Herkunft: Recherche: Durchspielen der App, 2026-12-23. Das Beispiel „C8" im Feld der Gruppenkennung sah aus wie eine bereits gesetzte Gruppe.

#### Scenario: Leeres Feld mit Beispiel
- **WHEN** ein leeres Eingabefeld ein Beispiel als Platzhalter zeigt
- **THEN** erscheint das Beispiel in gedämpfter Farbe, ein eingegebener Wert dagegen in der normalen Textfarbe

### Requirement: Ganze Zeile eines Schalters bedienbar

Wenn die Nutzerin in einer Zeile mit Beschriftung und Schalter auf die Beschriftung tippt, dann muss das System den Schalter umlegen. Bildschirmvorlesern muss die Zeile als ein einziges Bedienelement erscheinen. Herkunft: Recherche: Durchspielen der App, 2026-12-23. Ein Tipp auf den Namen einer Mensa blieb folgenlos.

#### Scenario: Tipp auf die Beschriftung
- **WHEN** die Nutzerin in der Mensenauswahl auf den Namen einer Mensa tippt
- **THEN** wählt das System diese Mensa aus oder ab, wie beim Tipp auf den Schalter
