## 1. Texte & Oberfläche

- [x] 1.1 Zweisprachige Texte (`schedule.planungVorbelegtHinweis_one` / `_other`) in `app/src/i18n/de.json` und `app/src/i18n/en.json` ergänzen.
- [x] 1.2 `app/src/areas/schedule/screens/PlanungScreen.tsx`: beim automatischen Vorbelegen eindeutiger Termine einen schließbaren Hinweis mit Anzahl und Grund anzeigen; beim Schließen bleibt die Auswahl erhalten.

## 2. Prüfung

- [x] 2.1 `app/src/areas/schedule/screens/PlanungScreen.test.tsx`: Tests im Block `describe('Hinweis auf automatisch vorbelegte Termine', …)` für Anzeige mit Anzahl/Grund, Ausbleiben ohne Vorbelegung und Schließen ohne Abwahl.
- [x] 2.2 Gesamtprüfung: `node tools/spec-check/src/cli.js`, `openspec validate planungsmodus-vorbelegung-hinweis`, `npm run lint`, `npm run typecheck` und `npm test -- --ci` laufen grün.
- [ ] 2.3 Change archivieren (`openspec archive planungsmodus-vorbelegung-hinweis`), sobald gemergt bzw. abgenommen.
