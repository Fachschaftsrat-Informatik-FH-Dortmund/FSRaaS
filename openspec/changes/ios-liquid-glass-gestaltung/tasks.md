## 1. Abhängigkeit, Mocks & zentrale Primitive

- [x] 1.1 `expo-glass-effect` direkt in `app/package.json` deklarieren und `package-lock.json` abgleichen; Jest-Mocks für `expo-glass-effect`, `expo-router/unstable-native-tabs` und `AccessibilityInfo.isReduceTransparencyEnabled` in `app/jest.setup.js` ergänzen.
- [x] 1.2 `app/src/ui/GlassSurface.tsx` anlegen (nutzt `GlassView` nur bei `Platform.OS === 'ios'`, `isLiquidGlassAvailable()` und deaktivierter „Transparenz reduzieren"-Einstellung; sonst opaker `View`). Verifikation: `GlassSurface.test.tsx` mit `describe('Plattformübliche iOS-Oberfläche mit Liquid Glass', …)` läuft grün.
- [x] 1.3 `app/src/theme/ThemeProvider.tsx`: manuelle Hell-/Dunkel-Wahl auf iOS über `Appearance.setColorScheme` an UIKit weiterreichen.

## 2. Stufe 1 — Native iOS-Navigation & Sheets

- [x] 2.1 `app/src/navigation/iosTabIcons.ts` anlegen und per `iosTabIcons.test.ts` gegen alle Tab-Schlüssel aus `tabIcons.tsx` absichern.
- [x] 2.2 `app/app/(tabs)/_layout.tsx`: auf iOS `NativeTabs` mit SF Symbols, `#FF6600`-Akzent und `minimizeBehavior="onScrollDown"` rendern; Android/Web behalten `<Tabs>`.
- [x] 2.3 `app/src/navigation/stackOptions.ts` anlegen und die fünf Stack-Layouts (`(schedule)`, `canteen`, `news`, `rooms`, `more`) auf native iOS-Kopfzeilen sowie `formSheet`-Präsentation für Auswahl-/Filter-/Sortier-/Einstellungsseiten umstellen; `Screen.tsx` um `contentInsetAdjustmentBehavior="automatic"` ergänzen.

## 3. Stufe 2 — Glas-Bedienelemente

- [x] 3.1 `app/src/ui/ConfirmDialog.tsx` und `app/src/ui/primitives.tsx` (`SegmentedControl`, `AppButton`-Abrundung auf iOS) auf `GlassSurface` bzw. iOS-Formgebung umstellen; bestehende Tests (`ConfirmDialog.test.tsx`, `primitives.test.tsx`) bleiben grün.
- [x] 3.2 Datums- und Wochen-Blätterleiste in `CanteenScreen.tsx` und `ScheduleScreen.tsx`, `VerwaltungsblattZugang.tsx`, `WochentagsLeiste.tsx` sowie Planungs-`Werkzeugzeile` (`PlanungScreen.tsx`) auf iOS mit schwebender `GlassSurface` versehen.
- [x] 3.3 Hinweis- und Status-Banner (`IntroHint.tsx`, `SchreibwarteschlangeStatus.tsx`, `AsyncStates.tsx`, `SemesterwechselBanner`) auf `GlassSurface` umstellen; Inset-Grouped-Listen in `MoreScreen.tsx`/`SettingsScreen.tsx` sowie `headerLargeTitle` in `more/_layout.tsx` ergänzen.

## 4. Prüfung & Abschluss

- [x] 4.1 Gesamtprüfung: `node tools/spec-check/src/cli.js`, `npx --yes @fission-ai/openspec@1.12.0 validate --specs`, `npm run lint`, `npm run typecheck` und `npm test -- --ci` laufen grün.
- [x] 4.2 Sichtprüfung im iOS-Simulator (hell/dunkel, Tab-Leiste, Kopfzeile, Sheet, Mensa-/Stundenplan-Blätterleiste); Screenshot prüfen und später datiertes Prüfprotokoll für die Geräteabnahme unter `specs/pruefprotokolle/` ablegen.
- [ ] 4.3 Change archivieren (`openspec archive ios-liquid-glass-gestaltung`), sobald das Abnahme-Prüfprotokoll vorliegt.
