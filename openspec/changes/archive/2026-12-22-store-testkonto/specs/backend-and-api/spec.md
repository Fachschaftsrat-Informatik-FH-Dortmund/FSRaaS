## ADDED Requirements

### Requirement: Beispieldaten für das Testkonto der Store-Prüfung

Das System muss dem Testkonto der Store-Prüfung auf allen geschützten Lese-Endpunkten ausschließlich erfundene Beispieldaten ausliefern, unabhängig davon, ob ein echter Bestand vorliegt. Die Beispieldaten müssen als solche erkennbar sein und dürfen keine echten Lehrenden, Module oder Räume enthalten. Schreibvorgänge des Testkontos auf Raumdaten muss es bestätigen, ohne sie zu speichern. Ein geschützter Endpunkt ohne Beispieldaten muss dem Testkonto mit 403 antworten. Herkunft: NEU, Change `store-testkonto`, 2026-12-22 (ADR 0022).

#### Scenario: Abruf mit echtem Bestand
- **WHEN** das Testkonto Stundenplan- oder Raumdaten abruft und ein echter Bestand vorliegt
- **THEN** enthält die Antwort nur Beispieldaten

#### Scenario: Stimmige Beispieldaten
- **WHEN** das Testkonto Stundenplan, Raumübersicht und Tagesbelegung abruft
- **THEN** ist ein Raum genau dann belegt, wenn die Beispieltermine ihn zu dieser Zeit belegen

#### Scenario: Prüfungstermine bleiben stehen
- **WHEN** das Testkonto den Prüfungsbestand an zwei Tagen desselben Monats abruft
- **THEN** sind Termine und Änderungszeitpunkt gleich

#### Scenario: Besetzt-Meldung des Testkontos
- **WHEN** das Testkonto einen Beispielraum als besetzt meldet
- **THEN** bestätigt das Backend die Meldung und speichert nichts
