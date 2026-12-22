## MODIFIED Requirements

### Requirement: Konflikthinweis bei überschneidenden Terminen

Wenn sich zwei aktive Termine des persönlichen Plans zeitlich überschneiden, muss das System beide Termine mit einem sichtbaren Konflikthinweis darstellen, unabhängig davon, ob sie offiziell oder eigen sind. Hat die Nutzerin die Überschneidung nach der Anforderung zur bewussten Übernahme trotz Konflikt angenommen, darf das System keinen wiederkehrenden Konflikthinweis mehr erzeugen; das Terminpaar trägt dann allein die Kennzeichnung „Konflikt" nach dem Requirement „Bewusste Übernahme trotz Konflikt". Die Annahme gilt ausschließlich für dieses Paar: Überschneidet sich einer der beiden Termine mit einem dritten, für den keine Annahme vorliegt, muss das System dafür einen Konflikthinweis erzeugen. Ist mindestens einer der beiden Termine deaktiviert, entsteht kein Konflikthinweis. Herkunft: NEU, entschieden 2026-09-06, Bindung der Annahme an das Terminpaar entschieden 2026-09-07, Bezug vom Status „fest" auf den aktiven Zustand umgestellt 2026-09-08; Beschriftung der Kennzeichnung an das Requirement „Bewusste Übernahme trotz Konflikt" angeglichen 2026-12-22; vormals SCHED-F-230 und „Konflikthinweis bei festen Terminen". Ohne die Ausnahme für den angenommenen Konflikt entstünde eine Dauerwarnung für etwas, das die Nutzerin bewusst so will. Ohne die Bindung an das Paar entstünde die umgekehrte Fehlerart: Wird ein angenommener Gegenpart entfernt und ein anderer Termin tritt an dieselbe Stelle, bliebe die neue, nie angenommene Kollision stumm — ein stillschweigend verschluckter Befund, den die Capability `security-and-privacy` untersagt. Die Umstellung folgt dem Entfall des Status „fest"/„vorgemerkt": Wer sich zwei zeitgleiche Angebote offenhalten will, deaktiviert eines davon und bekommt damit dieselbe Ruhe, die zuvor die Vormerkung gab.

#### Scenario: Zwei aktive Termine überschneiden sich
- **WHEN** zwei aktive Termine zeitlich überschneidend sind
- **THEN** stellt das System beide mit einem sichtbaren Konflikthinweis dar

#### Scenario: Konflikt wurde bewusst angenommen
- **WHEN** die Nutzerin die Überschneidung zweier aktiver Termine bewusst angenommen hat
- **THEN** zeigt das System keinen Konflikthinweis mehr, sondern allein die Kennzeichnung „Konflikt"

#### Scenario: Angenommener Gegenpart wird durch einen anderen Termin ersetzt
- **WHEN** die Nutzerin eine Überschneidung zweier aktiver Termine angenommen hat, einen der beiden Termine entfernt und einen anderen aktiven Termin anlegt, der sich mit dem verbliebenen überschneidet
- **THEN** stellt das System für dieses neue Paar wieder einen sichtbaren Konflikthinweis dar

#### Scenario: Dritter Termin überschneidet sich zusätzlich
- **WHEN** ein aktiver Termin eine angenommene Überschneidung mit einem zweiten und zusätzlich eine nicht angenommene mit einem dritten aktiven Termin hat
- **THEN** zeigt das System für das angenommene Paar allein die Kennzeichnung „Konflikt" und für das dritte Paar einen Konflikthinweis

#### Scenario: Einer der Termine ist deaktiviert
- **WHEN** sich zwei Termine überschneiden und mindestens einer davon deaktiviert ist
- **THEN** erzeugt das System keinen Konflikthinweis
