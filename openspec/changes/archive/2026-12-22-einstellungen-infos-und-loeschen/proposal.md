## Why

Der Einstellungsbildschirm endet mit dem Platzhalter „Weitere Einstellungen
folgen". Der Info-Teil fehlt: ferngepflegte Links, Version, Lizenzen,
Datenschutz und „Alle lokalen Daten löschen" (Roadmap-Schritt 10).

## What Changes

- Eintrag „Links und Downloads" unter „Mehr" aus den ferngepflegten Stammdaten.
- Im Einstellungsbildschirm: Version und Build-Nummer, Bibliotheken als
  Unterseite, Datenschutzerklärung samt Einwilligungsstatus, „Alle lokalen
  Daten löschen" mit Rückfrage.
- Der Platzhalter `settings.moreSoon` entfällt.

### Nicht-Ziele

- Rückmeldeweg an den FSR (die Kontaktadresse ist noch nicht benannt).
- Einstiegspunkt zur Kontolöschung, Push, Lieblingsgerichte-Schalter.
- Datenschutztext und dessen Adresse.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `settings`: Links, Version, Bibliotheken, Datenschutzanzeige und
  Löschaktion um Scenarios und Festlegungen ergänzt.
- `data-and-storage`: „Nutzeraktion ‚Alle lokalen Daten löschen'" um
  Reihenfolge, Schreibsperre, Neustart und Teilfehler ergänzt.

## Impact

- `app/src/areas/settings`, `app/src/areas/more`, `app/src/storage`, Routen
  unter `app/app/(tabs)/more/`, `navMap.ts`, i18n.
- Neue Abhängigkeit `expo-application` 57 (MIT); braucht einen neuen nativen
  Build.
- Erzeugte Datei `areas/settings/assets/lizenzen.json`: Jede Änderung an den
  Paketnamen verlangt `npm run lizenzen`.
- Vertrag und Backend bleiben unverändert.
