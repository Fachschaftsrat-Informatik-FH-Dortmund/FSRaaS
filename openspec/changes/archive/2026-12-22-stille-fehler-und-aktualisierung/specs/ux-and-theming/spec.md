## MODIFIED Requirements

### Requirement: Manuelle Aktualisierungsgeste für abrufbare entfernte Daten

Das System muss für jede Ansicht mit direkt abrufbaren entfernten Daten eine manuelle Aktualisierungsgeste oder eine gleichwertige, sichtbare Aktualisieren-Aktion bereitstellen. In Raumsuche, „Links und Downloads", „Prüfungen" und „Alle Mensen" erscheint der Aktualisierungsanzeiger der Geste nur nach dem Ziehen, nicht bei automatischem Nachladen. Herkunft: NEU (vormals UX-F-160).

#### Scenario: Herunterziehen im Mensaplan
- **WHEN** die Nutzerin im Mensaplan die Ansicht nach unten zieht
- **THEN** löst das System eine Aktualisierung der angezeigten Daten aus

#### Scenario: Automatisches Nachladen
- **WHEN** eine dieser Ansichten ihre Daten ohne Zutun der Nutzerin nachlädt
- **THEN** zeigt das System keinen Aktualisierungsanzeiger der Geste

#### Scenario: Sichtbare Aktion neben der Geste
- **WHEN** die Nutzerin in Raumsuche, „Links und Downloads", „Prüfungen" oder „Alle Mensen" die Geste nicht nutzen kann
- **THEN** aktualisiert eine sichtbare Aktion „Aktualisieren" dieselben Daten
