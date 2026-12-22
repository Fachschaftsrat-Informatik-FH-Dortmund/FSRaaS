## 1. Abhängigkeit

- [x] 1.1 `expo-application` eintragen. Prüfen: `npm ci`, `npx audit-ci`.

## 2. Logik

- [x] 2.1 Schreibsperre, SecureStore-Namen und Löschablauf. Prüfen:
  `lokaleDatenLoeschen.test.ts`.
- [x] 2.2 Lizenzliste erzeugen. Prüfen: `lizenzen.test.ts`.

## 3. Oberfläche

- [x] 3.1 Links unter „Mehr". Prüfen: `LinksScreen.test.tsx`.
- [x] 3.2 Version, Datenschutz, Löschen, Bibliotheken. Prüfen:
  `SettingsScreen.test.tsx`, `BibliothekenScreen.test.tsx`.
- [x] 3.3 Texte in `de.json` und `en.json`. Prüfen: `parity.test.ts`.

## 4. Anforderungsbestand

- [x] 4.1 Spec-Deltas. Prüfen: `spec-check`, `openspec validate`.
