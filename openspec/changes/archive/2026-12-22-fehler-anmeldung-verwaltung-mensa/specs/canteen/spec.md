## MODIFIED Requirements

### Requirement: Tageswechsel durch Wischen

Wenn die Nutzerin waagerecht über die Gerichtsliste wischt, muss das System zum benachbarten Tag wechseln. Ausgangspunkt ist jeweils der angezeigte Tag. Herkunft: NEU, vgl. L-048 (dieselbe Geste in der Flutter-App, dort über ein Fenster von 14 Tagen); vormals MENSA-F-046. Klargestellt mit dem Change `fehler-anmeldung-verwaltung-mensa`, 2026-12-22.

#### Scenario: Wischgeste über die Liste
- **WHEN** die Nutzerin waagerecht über die Gerichtsliste wischt
- **THEN** wechselt das System zum benachbarten Tag

#### Scenario: Wiederholtes Wischen
- **WHEN** die Nutzerin zweimal nacheinander in dieselbe Richtung wischt
- **THEN** wechselt das System um zwei Tage in Folge, ohne Tage zu überspringen oder stehen zu bleiben

### Requirement: Aktueller Tag als Ausgangspunkt der Tagesauswahl

Beim Öffnen der Hauptansicht muss das System den aktuellen Tag als gewählten Tag führen, auch wenn dieser ein Samstag oder Sonntag ist und keine der gewählten Mensen an ihm ein Angebot führt. Wechselt das Datum, während die App offen oder im Hintergrund ist, muss eine Ansicht, die auf dem bisherigen aktuellen Tag steht, auf den neuen wechseln; ein abweichend gewählter Tag bleibt, solange er nicht vergangen ist. Herkunft: NEU, entschieden 2026-09-05. Datumswechsel ergänzt mit dem Change `fehler-anmeldung-verwaltung-mensa`, 2026-12-22.

#### Scenario: Öffnen an einem Werktag
- **WHEN** die Nutzerin die Hauptansicht an einem Werktag öffnet
- **THEN** ist der aktuelle Tag der gewählte Tag

#### Scenario: Öffnen an einem angebotsfreien Wochenendtag
- **WHEN** die Nutzerin die Hauptansicht an einem Samstag oder Sonntag öffnet, an dem keine der gewählten Mensen ein Angebot führt
- **THEN** ist der aktuelle Tag der gewählte Tag und das System zeigt für ihn den Leerzustand „kein Angebot"

#### Scenario: App bleibt über Nacht offen
- **WHEN** die Ansicht auf dem aktuellen Tag steht und die App am Folgetag wieder in den Vordergrund kommt oder offen den Datumswechsel erlebt
- **THEN** zeigt das System den neuen aktuellen Tag

#### Scenario: Gewählter Tag über den Datumswechsel
- **WHEN** die Nutzerin einen späteren Tag gewählt hat und das Datum wechselt, ohne ihn zu überschreiten
- **THEN** bleibt der gewählte Tag angezeigt

### Requirement: Sichtbare Fehlermeldung beim Ladefehler

Falls beim Laden des Speiseplans ein Fehler auftritt, muss das System ihn der Nutzerin sichtbar machen, statt ihn stillschweigend zu verwerfen. Scheitert nur der Abruf einzelner gewählter Mensen, muss das System diese als nicht geladen kennzeichnen, statt „kein Speiseplan" anzugeben, und die übrigen weiter anzeigen. Herkunft: Alt: bewusst verworfen (vormals MENSA-F-060). Teilausfall ergänzt mit dem Change `fehler-anmeldung-verwaltung-mensa`, 2026-12-22.

#### Scenario: Fehler beim Laden
- **WHEN** beim Laden des Speiseplans ein Fehler auftritt
- **THEN** zeigt das System der Nutzerin eine sichtbare Fehlermeldung, statt den Fehler zu verwerfen

#### Scenario: Abruf einer von mehreren Mensen scheitert
- **WHEN** für eine gewählte Mensa ohne zwischengespeicherten Stand der Abruf scheitert und für eine andere gelingt
- **THEN** zeigt das System die geladenen Gerichte und zur ausgefallenen Mensa einen Ladefehler mit Wiederholmöglichkeit

### Requirement: Lokale Benachrichtigung bei Lieblingsgericht im Tagesplan

Wenn der Tages-Speiseplan einer gewählten Mensa ein als Lieblingsgericht geführtes Gericht enthält, muss das System die Nutzerin per lokaler Gerätebenachrichtigung darüber informieren. Maßgeblich ist der Kalendertag in der Ortszeit des Geräts. Herkunft: NEU (vormals MENSA-F-100). Klargestellt mit dem Change `fehler-anmeldung-verwaltung-mensa`, 2026-12-22.

#### Scenario: Lieblingsgericht im Tagesangebot
- **WHEN** der Tagesplan einer gewählten Mensa ein Lieblingsgericht enthält
- **THEN** löst das System eine lokale Gerätebenachrichtigung aus

#### Scenario: Abgleich kurz nach Mitternacht
- **WHEN** der Abgleich kurz nach Mitternacht läuft
- **THEN** prüft das System den Tagesplan des lokalen Tages, nicht den des Vortags
