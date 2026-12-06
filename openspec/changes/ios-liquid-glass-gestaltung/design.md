## Context

Die iOS-App baut gegen das aktuelle iOS-SDK (Xcode 27.2 / iOS 27.2) mit Expo SDK 57 und React Native 0.86.3. Sowohl `expo-router/unstable-native-tabs` (`NativeTabs`) als auch `expo-glass-effect` (`GlassView`, `isLiquidGlassAvailable`) sind bereits Bestandteil von Expo SDK 57 und im iOS-Podfile verankert.

Anlass ist der direkte Wunsch nach einer zeitgemäßen Apple-Plattformgestaltung (Liquid Glass für Navigation, Sheets und schwebende Bedienelemente), ohne dabei auf Android oder im Web-Export (`admin-web`) Verhalten, Kontrast oder F-Droid-Konformität zu verlieren.

## Goals / Non-Goals

**Goals:**
- Echte native iOS-Tab-Leiste (`NativeTabs`) mit SF Symbols, `#FF6600`-Akzent und Scroll-Minimierung (`onScrollDown`) auf iOS, während Android und Web unverändert `<Tabs>` verwenden.
- Transparente native Stack-Kopfzeilen und native `formSheet`-Präsentation für Auswahl-, Filter-, Sortier- und Einstellungs-Unterseiten auf iOS.
- Eine zentrale Primitive `GlassSurface` in `app/src/ui/GlassSurface.tsx` für gläserne Chrome-/Steuerelemente mit automatischem Rückfall auf `colors.surface` bei „Transparenz reduzieren", älterem iOS, Android und Web.
- Manuelle Hell-/Dunkel-Wahl (`UX-F-030`) über `Appearance.setColorScheme` an UIKit durchreichen, damit natives Glas sofort im gewählten Thema rendert.

**Non-Goals:**
- Keine gläserne Einfärbung von Stundenplan-Kacheln (`UX-N-010`, Mindestkontrast 4,5:1), Semesterticket-Untergrund (`TICKET_PAPIER = '#FFFFFF'`) oder Fließtext-Listen.
- Keine Änderung an Android- oder Web-Funktionalität (`NFR-F-180`).
- Keine neuen proprietären oder netzabhängigen Abhängigkeiten (`NFR-N-170`).

## Decisions

**1. Natives Liquid Glass über `NativeTabs` + `expo-glass-effect` statt CSS-/Shadow-Nachbau.**
`NativeTabs` nutzt `UITabBarController` und liefert unter iOS 26+ automatisch die schwebende Liquid-Glass-Tableiste. `GlassView` nutzt `UIGlassEffect` und fällt auf anderen Plattformen automatisch zurück. Ein eigener Blur-/Shadow-Nachbau wäre inkonsistent mit dem System und würde bei „Transparenz reduzieren" nicht systemkonform reagieren.

**2. Zentrale Primitive `GlassSurface` mit expliziter Prüfung von `isLiquidGlassAvailable()` und `reduceTransparency`.**
Statt `GlassView` direkt über alle Screens zu verteilen, kapselt `GlassSurface` Plattformprüfung, `isLiquidGlassAvailable()`, `AccessibilityInfo.isReduceTransparencyEnabled()` (plus Listener `reduceTransparencyChanged`), das wirksame `scheme` und den opaken Rückfall (`fallbackBackground ?? colors.surface`). Damit bleibt jede Einsatzstelle über genau eine Primitive testbar.

**3. Gezielte Einsatzstellen nach Apple HIG (Chrome über Inhalt, nicht jeder Textblock).**
- Tab-Leiste (`NativeTabs`) & Stack-Kopfzeilen (ohne starres `headerStyle.backgroundColor` auf iOS, damit UIKit die Glas-Leiste zeichnet; `headerLargeTitle` auf „Mehr").
- Modale Sheets (`formSheet` mit Grabber) für Filter, Sortierung, Mensen-Auswahl, Planungs-Einstellungen und Termindetail sowie `GlassSurface` + Grabber auf `VerwaltungsblattZugang`.
- Schwebende Bedienelemente & Hinweise: `ConfirmDialog`, `SegmentedControl`, Datums-/Wochen-Blätterleiste, `WochentagsLeiste`, Planungs-`Werkzeugzeile`, `IntroHint`, `SchreibwarteschlangeStatus`, `DataAgeBanner` und `SemesterwechselBanner` (Banner wechseln bei aktivem Glas über `useLiquidGlassActive()` auf `colors.text` für den Kontrast).
- Inset-Grouped-Karten (`surface`) für die Listen in „Mehr" und „Einstellungen".

**4. Native Appearance-Synchronisation im `ThemeProvider`.**
`Appearance.setColorScheme(mode === 'system' ? null : mode)` auf iOS sorgt dafür, dass System-Komponenten (`UITabBar`, `UINavigationBar`, `UIGlassEffect`, `formSheet`) auch bei manueller Übersteuerung (`UX-F-030`) hell bzw. dunkel mitziehen.

## Risks / Trade-offs

- [`unstable-native-tabs` trägt „unstable" im Importpfad] → Auf iOS isoliert in `app/app/(tabs)/_layout.tsx`; Android und Web nutzen weiterhin `<Tabs>`. Falls ein künftiges Expo-Release den Pfad stabilisiert, ändert sich genau eine Importzeile.
- [`headerTransparent` vs. `contentInsetAdjustmentBehavior`] → Auf iOS darf `headerStyle.backgroundColor` nicht starr gesetzt werden, sonst übermalt UIKit die native Kopfzeile opak. Gleichzeitig müssen `ScrollView`-Inhalte `contentInsetAdjustmentBehavior="automatic"` tragen, damit die Kopfzeile keinen Inhalt verdeckt. Per Sichtprüfung im Simulator zu bestätigen.
- [Tab-Wechsel-Hooks (`useStartView`, `useQuickActionRouting`)] → Werden weiterhin im gemeinsamen `TabsLayout` ausgeführt und per Laufzeittest im iOS-Simulator geprüft.
