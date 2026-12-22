## 1. Abhängigkeit

- [x] 1.1 `re2js` 2.12.0 fest eingetragen. Prüfen: `npx audit-ci`, `expo export`.

## 2. Logik

- [x] 2.1 `news/suche.ts`: Filter, einfache Suche, Übersetzung und Auswertung
  des Ausdrucks. Prüfen: `suche.test.ts`.

## 3. Oberfläche

- [x] 3.1 Suchfeld, Filter, Schalter, Kennzeichnungen und „Keine Treffer" in
  `NewsScreen`. Prüfen: `NewsSuche.test.tsx`.
- [x] 3.2 Texte in `de.json` und `en.json`. Prüfen: Schlüsselvergleich.

## 4. Anforderungsbestand

- [x] 4.1 Spec-Delta, Offene Frage zur Engine entfernt. Prüfen: `spec-check`,
  `openspec validate`.
