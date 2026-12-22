## ADDED Requirements

### Requirement: Laufwege über das eigene Backend beziehen

Wenn ein Referenzraum angegeben ist, muss das System die Laufwege kontofrei über das eigene Backend (INT-008) beziehen. Ein vorgehaltener Stand gilt wie bei den ferngepflegten Stammdaten höchstens einen Tag als aktuell und wird danach erneut abgerufen; scheitert dieser Abruf, darf das System den vorgehaltenen Stand weiter verwenden. Herkunft: NEU, Change `naechster-freier-raum`, 2026-12-03.

#### Scenario: Laufwege nicht abrufbar
- **WHEN** der Abruf der Laufwege scheitert und kein vorgehaltener Stand vorliegt
- **THEN** zeigt das System eine Fehlermeldung mit Wiederholen-Möglichkeit, und der Weg zur allgemeinen Suche bleibt erreichbar

### Requirement: Fußweg als kürzester Weg im Laufwege-Graphen

Das System muss den Fußweg vom Referenzraum zu einem Raum als kleinste Summe der Gewichte entlang der erfassten Laufwege bestimmen. Jeder Eintrag gilt in beide Richtungen; sind beide Richtungen mit verschiedenen Gewichten erfasst, zählt das kleinere. Zwischenpunkte müssen weder Räume mit Terminen noch Räume der kuratierten Liste sein. Raumkennungen werden ohne Rücksicht auf Groß-/Kleinschreibung und umgebende Leerzeichen verglichen. Einen Eintrag mit negativem Gewicht muss das System übergehen und protokollieren. Herkunft: NEU, Change `naechster-freier-raum`, 2026-12-03. Grundlage ist die Festlegung vom 2026-08-26, die Laufwege als Nachbarschaftsgraphen mit Fußweg-Minuten als Gewicht zu führen; gepflegt werden damit nur Nachbarschaften, nicht jedes Raumpaar.

#### Scenario: Weg über einen Zwischenpunkt
- **WHEN** vom Referenzraum ein Laufweg zu einem Treppenhaus und von dort einer zu einem freien Raum erfasst ist
- **THEN** gilt als Fußweg zu diesem Raum die Summe beider Gewichte

#### Scenario: Eintrag in Gegenrichtung
- **WHEN** nur der Laufweg von einem anderen Raum zum Referenzraum erfasst ist
- **THEN** gilt er ebenso für den Weg vom Referenzraum dorthin

#### Scenario: Kürzerer Umweg
- **WHEN** der Weg über Zwischenpunkte kürzer ist als der unmittelbar erfasste Laufweg
- **THEN** gilt der kürzere Weg

### Requirement: Nähe-Suche nach Fußweg ordnen

Solange ein Referenzraum mit erfassten Laufwegen angegeben ist, muss das System die im gewählten Zeitraum freien Räume nach Fußweg aufsteigend ordnen, bei Gleichstand nach Raumkennung, zu jedem den Fußweg in Minuten nennen und die Räume mit dem kleinsten Fußweg als nächstgelegen kennzeichnen. Zeitraum, Größenklasse, E-Key-Filter und die Beschränkung auf die kuratierte Raumliste gelten unverändert. Besetzt-Meldungen werden angezeigt, schließen einen Raum aber weder aus noch ändern sie die Reihenfolge. Herkunft: NEU, Change `naechster-freier-raum`, 2026-12-03. Eine einzelne kontofreie Meldung soll keinen Raum verschwinden lassen; die Nutzerin sieht sie und kann den nächsten Eintrag wählen.

#### Scenario: Näherer Raum zuerst
- **WHEN** zwei freie Räume mit erfasstem Fußweg von 4 und 1 Minuten vorliegen
- **THEN** steht der Raum mit 1 Minute oben und ist als nächstgelegen gekennzeichnet

#### Scenario: Näherer Raum ist belegt
- **WHEN** der nächstgelegene Raum der Raumliste im gewählten Zeitraum belegt ist
- **THEN** erscheint er nicht, und der nächste freie Raum ist als nächstgelegen gekennzeichnet

#### Scenario: Referenzraum ist selbst frei
- **WHEN** der Referenzraum selbst auf der kuratierten Liste steht und im gewählten Zeitraum frei ist
- **THEN** steht er ohne Fußweg oben

#### Scenario: Näherer Raum als besetzt gemeldet
- **WHEN** für den nächstgelegenen freien Raum eine gültige Besetzt-Meldung vorliegt
- **THEN** bleibt er an seiner Stelle und trägt den Hinweis auf die Meldung

### Requirement: Rückfall auf die allgemeine Suche in der Nähe-Suche

Falls kein im gewählten Zeitraum freier Raum über Laufwege vom Referenzraum erreichbar ist, muss das System darauf hinweisen, dass kein naher freier Raum gefunden wurde, und die allgemeine Suche nach freien Räumen anbieten. Falls freie Räume ohne erfassten Fußweg neben erreichbaren vorliegen, muss das System deren Anzahl nennen und ebenfalls die allgemeine Suche anbieten. Herkunft: NEU, Change `naechster-freier-raum`, 2026-12-03; der Leerzustand steht bereits in „UI-Flows & Zustände". Ohne die Anzahl sähe eine lückenhaft gepflegte Laufwege-Liste aus, als wären die übrigen Räume belegt.

#### Scenario: Kein freier Raum erreichbar
- **WHEN** zum Referenzraum Laufwege erfasst sind, aber kein erreichbarer Raum im Zeitraum frei ist
- **THEN** zeigt das System den Hinweis „kein naher freier Raum gefunden" und bietet die allgemeine Suche an

#### Scenario: Freie Räume ohne erfassten Fußweg
- **WHEN** neben erreichbaren freien Räumen weitere freie Räume ohne Verbindung zum Referenzraum vorliegen
- **THEN** nennt das System deren Anzahl und bietet die allgemeine Suche an

### Requirement: Referenzraum entfernen

Solange ein Referenzraum angegeben ist, muss das System der Nutzerin das Entfernen ermöglichen und danach wieder die allgemeine Suche nach freien Räumen zeigen. Herkunft: NEU, Change `naechster-freier-raum`, 2026-12-03.

#### Scenario: Zur allgemeinen Suche zurück
- **WHEN** die Nutzerin den Referenzraum entfernt
- **THEN** zeigt das System wieder alle freien Räume ohne Fußweg-Angabe
