## MODIFIED Requirements

### Requirement: Kalenderexport in Gerätekalender

Das System muss der Nutzerin das Übertragen der ausgewählten Termine in einen von ihr gewählten Gerätekalender ermöglichen, mit Angabe eines Zeitraums. Zur Wahl stehen nur Kalender, in die das System schreiben darf. Die Übertragung muss dieselben Termine enthalten wie der Datei-Export bei gleicher Auswahl, mit Uhrzeiten der Zeitzone Europe/Berlin. Das System darf im Gerätekalender nur die Liste der Kalender und selbst angelegte Einträge lesen, nie fremde Termine auswerten. Gab es bereits eine Übertragung, muss das System anbieten, sie zu ersetzen; vorbelegt ist Ersetzen. Es darf dabei nur selbst angelegte Einträge entfernen, deren Titel, Ort und Beginn unverändert sind, und muss die Zahl der nicht ersetzten Einträge nennen. Herkunft: Recherche: alte apps/android-fb4, dialog/CalendarExportDialog.java, 2026-08-25 (vormals SCHED-F-175). Leserecht und Ersetzen ergänzt 2026-12-22: Ohne Leserecht lässt sich der Zielkalender nicht wählen, ohne Ersetzen verdoppelt jede erneute Übertragung den Plan.

#### Scenario: Übertragung in den Gerätekalender
- **WHEN** die Nutzerin einen Zielkalender und einen Zeitraum wählt
- **THEN** überträgt das System die ausgewählten Termine in diesen Kalender

#### Scenario: Für ein Vorkommen deaktivierter Termin
- **WHEN** eine wöchentliche Veranstaltung für ein Vorkommen im Zeitraum deaktiviert ist
- **THEN** fehlt im Gerätekalender genau dieses Vorkommen

#### Scenario: Erneute Übertragung
- **WHEN** die Nutzerin erneut überträgt und Ersetzen gewählt ist
- **THEN** legt das System die neuen Einträge an und entfernt danach die unveränderten der vorherigen Übertragung

#### Scenario: Im Kalender geänderter Eintrag
- **WHEN** die Nutzerin Titel, Ort oder Beginn eines übertragenen Eintrags im Kalender geändert hat und erneut überträgt
- **THEN** bleibt dieser Eintrag stehen und das System nennt die Zahl der nicht ersetzten Einträge

#### Scenario: Übertragung scheitert
- **WHEN** das Anlegen eines Eintrags scheitert
- **THEN** nimmt das System die bereits angelegten Einträge zurück, lässt die vorherige Übertragung stehen, meldet den Fehler sichtbar und nennt die Zahl der Einträge, die sich nicht zurücknehmen ließen

#### Scenario: Kein beschreibbarer Kalender
- **WHEN** auf dem Gerät kein Kalender vorhanden ist, in den das System schreiben darf
- **THEN** erklärt das System das und verweist auf den Datei-Export
