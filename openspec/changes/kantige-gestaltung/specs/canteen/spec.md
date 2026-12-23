## ADDED Requirements

### Requirement: Schließtag aller gewählten Mensen

Falls alle gewählten Mensen am angezeigten Tag geschlossen sind, muss das System das als Hauptaussage der Ansicht nennen, mitsamt Grund und Wiedereröffnungstag, und darf nicht zusätzlich melden, dass kein Speiseplan vorliegt. Ist ein Wiedereröffnungstag bekannt, muss es eine Aktion anbieten, die den angezeigten Tag auf den frühesten dieser Tage setzt. Herkunft: Recherche: Durchspielen der App, 2026-12-23. In den Weihnachtsferien stand „Heute kein Angebot" groß über dem klein gesetzten Schließgrund, und zum nächsten Öffnungstag führten sieben Tipps.

#### Scenario: Ferien
- **WHEN** alle gewählten Mensen am angezeigten Tag geschlossen sind und frühestens am 4. Januar wieder öffnen
- **THEN** nennt das System die Schließung als Hauptaussage und bietet einen Sprung zum 4. Januar an

#### Scenario: Sprung ausgelöst
- **WHEN** die Nutzerin diese Aktion auslöst
- **THEN** zeigt das System den Speiseplan des genannten Tages

#### Scenario: Kein Wiedereröffnungstag bekannt
- **WHEN** für keine der geschlossenen Mensen ein Wiedereröffnungstag bekannt ist
- **THEN** bietet das System keinen Sprung an

### Requirement: Leerzustand nennt den angezeigten Tag

Das System darf im Leerzustand des Mensaplans nur dann von „heute" sprechen, wenn der angezeigte Tag der aktuelle Tag ist. Herkunft: Recherche: Durchspielen der App, 2026-12-23.

#### Scenario: Leerzustand an einem anderen Tag
- **WHEN** die Nutzerin zu einem anderen als dem aktuellen Tag geblättert hat und für ihn kein Angebot vorliegt
- **THEN** spricht der Leerzustand von „an diesem Tag"

### Requirement: Eindeutige Zuordnung der Mensen zur Schnittstelle

Das System muss jeder gepflegten Mensa des Ausgangsbestands eine eigene Kennung der Mensa-Schnittstelle zuordnen und ihren Namen in richtiger deutscher Schreibweise führen. Herkunft: Recherche: mensa.fb4.it, Abgleich der Standortliste, 2026-12-23. Soest trug die Kennung der Galerie (451 statt 482) und zeigte deshalb deren Speiseplan; fünf Namen standen ohne Umlaute im Bestand.

#### Scenario: Ausgangsbestand
- **WHEN** das System den Ausgangsbestand der Mensen anlegt
- **THEN** kommt jede Kennung der Schnittstelle darin höchstens einmal vor
