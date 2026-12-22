## Why

An mehreren Stellen erfüllt die App bestehende Requirements nicht:

- Nicht lesbare Stundenplan-Einträge werden gezählt, aber nirgends angezeigt;
  der nächste Schreibvorgang überschreibt sie endgültig.
- In der Web-Verwaltung und im Mensaplan erscheinen Rückmeldungen über
  `Alert.alert`, das in `react-native-web` nichts tut.
- „Entfernen" in der Verwaltung wirkt ohne Rückfrage.
- „Alle Mensen" zeigt das Datum im ISO-Format und Gerichte ohne Komponenten-,
  CO₂- und Allergengliederung.
- Raumsuche, „Links und Downloads", „Prüfungen" und „Alle Mensen" haben keine
  manuelle Aktualisierung.

## What Changes

- Nicht lesbare Rohdaten des Stundenplans werden vor dem ersten Schreiben
  gesichert; die Wochenansicht weist darauf hin.
- Alle `Alert`-Verwendungen weichen Dialog oder Hinweistext; ein Wächtertest
  verbietet `Alert` künftig.
- Rückfrage vor dem Entfernen von Mensa, Raum, Link und Laufweg.
- „Alle Mensen" nutzt Datum und Gerichtsangaben der Hauptansicht.
- Ziehen zum Aktualisieren samt sichtbarer Aktion „Aktualisieren".

### Nicht-Ziele

- Wiederherstellung gesicherter Stundenplan-Einträge.
- Sortierung, Gruppierung und Preise der Ansicht „Alle Mensen".
- Backend.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `data-and-storage`: Sicherung und Hinweis bei nicht lesbarem Bestand; Umgang
  der Sicherung beim Leeren und Zurücksetzen.
- `admin`: sichtbare Rückmeldungen auch im Web, Rückfrage vor dem Entfernen.
- `ux-and-theming`: Aktualisierungsanzeiger nur beim Ziehen, sichtbare Aktion
  neben der Geste.
