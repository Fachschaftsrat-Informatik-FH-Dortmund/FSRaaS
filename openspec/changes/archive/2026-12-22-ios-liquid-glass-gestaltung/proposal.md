## Why

Die iOS-App läuft auf iOS 26/27 bislang mit rein flachen, auf allen Plattformen identisch gezeichneten Tab- und Navigationsleisten sowie durchgehend opaken Bedienelementen. Unter iOS wirkt die Oberfläche dadurch wie ein fremder Port statt wie eine systemeigene Apple-App, obwohl Expo SDK 57 (`expo-router/unstable-native-tabs` und `expo-glass-effect`) Apples natives Liquid Glass direkt über UIKit bereitstellt und ohne proprietäre Android-Abhängigkeiten auskommt.

## What Changes

- Auf iOS ab Version 26 nutzt die App für Navigationsleisten (Tab-Leiste über `NativeTabs` mit SF Symbols, transparente Navigationsleisten, native Sheets) sowie für ausgewählte schwebende Bedienelemente (Bestätigungsdialog, Segmentauswahl, Datums-/Wochen-Blätterleiste) Apples natives Liquid Glass.
- Die Akzentfarbe `#FF6600`, die Laufzeitreaktion auf das Systemerscheinungsbild, die manuelle Hell-/Dunkel-Übersteuerung (auf iOS zusätzlich an `Appearance.setColorScheme` gekoppelt) sowie die Barrierefreiheits- und Kontrastregeln bleiben vollständig erhalten.
- Bei aktivierter Systemeinstellung „Transparenz reduzieren", auf älteren iOS-Ständen sowie auf Android und Web fällt die Oberfläche automatisch auf die opaken Flächen des Farbsystems zurück.
- Kritische Inhaltsflächen wie Stundenplan-Kacheln (Mindestkontrast 4,5:1) und der weiße Papierhintergrund des Semestertickets (`#FFFFFF`) bleiben bewusst opak.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `ux-and-theming`: Ergänzt das Requirement „Plattformübliche iOS-Oberfläche mit Liquid Glass", das den Einsatz von Liquid Glass für iOS-Navigation und schwebende Steuerelemente, die Rückfallregeln bei reduzierter Transparenz bzw. auf Android/Web und die Ausnahme für kontrastkritische Inhaltsflächen festlegt.

## Impact

**Roadmap:** Querschnittlich. Erhält F-Droid-Tauglichkeit (`NFR-N-170`) und funktionale Plattformgleichheit (`NFR-F-180`), da `expo-glass-effect` auf Android/Web ein regulärer `View`-Rückfall ohne Drittanbieter-SDK ist und `NativeTabs` auf iOS ausschließlich auf UIKit basiert.

**Betroffener Code:**
- `app/package.json` / `app/package-lock.json` — direkte Deklaration von `expo-glass-effect` (bereits über Expo im Abhängigkeitsbaum vorhanden)
- `app/jest.setup.js` — Mocks für `expo-glass-effect`, `expo-router/unstable-native-tabs` und `AccessibilityInfo.isReduceTransparencyEnabled`
- `app/src/ui/GlassSurface.tsx` — zentrale Primitive mit automatischem Rückfall bei „Transparenz reduzieren", älterem iOS, Android und Web
- `app/src/theme/ThemeProvider.tsx` — Synchronisation des manuellen Hell-/Dunkel-Modus mit `Appearance.setColorScheme` auf iOS
- `app/app/(tabs)/_layout.tsx` & `app/src/navigation/iosTabIcons.ts` — `NativeTabs` mit SF Symbols auf iOS
- `app/src/navigation/stackOptions.ts` & die fünf Stack-Layouts unter `app/app/(tabs)/` — transparente iOS-Kopfzeilen und `formSheet`-Sheets
- `app/src/ui/Screen.tsx`, `app/src/ui/ConfirmDialog.tsx`, `app/src/ui/primitives.tsx`, `CanteenScreen.tsx`, `ScheduleScreen.tsx`
