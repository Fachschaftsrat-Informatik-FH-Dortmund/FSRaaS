import { Platform } from 'react-native';
import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useTranslation } from 'react-i18next';

import { Fehleransicht } from '@/errors/Fehleransicht';
import { iosTabSymbols } from '@/navigation/iosTabIcons';
import { useQuickActionRouting } from '@/navigation/quickActions';
import { tabIcon } from '@/navigation/tabIcons';
import { useStartView } from '@/navigation/useStartView';
import { RADIUS, useTheme } from '@/theme';
import { useReducedMotion } from '@/ui/reducedMotion';

// Gilt für jede Ansicht in allen Tabs.
export const unstable_settings = { screenErrorBoundary: Fehleransicht };

// Tab-Leiste mit genau vier Bereichen (SHELL-F-060); alles Übrige liegt im
// „Mehr"-Tab, der selbst ein verschachtelter Stack ist (SHELL-F-010, ADR 0013).
// Jeder Tab hält seinen eigenen Stack und behält ihn bei Tab-Wechsel; erneutes
// Antippen kehrt zur Wurzel zurück — beides Standardverhalten des Navigators
// (SHELL-F-080/F-085), hier nicht abgeschaltet. Die Symboltabelle (UX-F-150)
// liegt in src/navigation/tabIcons.tsx bzw. iosTabIcons.ts (SHELL-F-050:
// Routendateien tragen keine Fachlogik).

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();

  useStartView(); // SHELL-F-070 (Startansicht), SET-F-160 (zuletzt genutzt)
  useQuickActionRouting(); // SHELL-F-040 (Schnellzugriffe), SHELL-F-100 (Rückweg)

  // Unter iOS native UITabBar (unter iOS 26+ automatisch schwebendes Liquid Glass).
  if (Platform.OS === 'ios') {
    return (
      <NativeTabs tintColor={colors.accent} minimizeBehavior="onScrollDown">
        <NativeTabs.Trigger name="(schedule)">
          <NativeTabs.Trigger.Icon sf={iosTabSymbols['(schedule)']} />
          <NativeTabs.Trigger.Label>{t('nav.schedule')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="canteen">
          <NativeTabs.Trigger.Icon sf={iosTabSymbols.canteen} />
          <NativeTabs.Trigger.Label>{t('nav.canteen')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="news">
          <NativeTabs.Trigger.Icon sf={iosTabSymbols.news} />
          <NativeTabs.Trigger.Label>{t('nav.news')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="rooms">
          <NativeTabs.Trigger.Icon sf={iosTabSymbols.rooms} />
          <NativeTabs.Trigger.Label>{t('nav.rooms')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="more">
          <NativeTabs.Trigger.Icon sf={iosTabSymbols.more} />
          <NativeTabs.Trigger.Label>{t('nav.more')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    );
  }

  return (
    <Tabs
      screenOptions={{
        // Kopfzeile an Ort und Stelle überblenden statt waagerecht verschieben —
        // sonst wirkt der Titelwechsel beim Tab-Wechsel unruhig
        // (specs/platform/ux-and-theming.md, zu UX-F-170 / UX-N-030).
        animation: reducedMotion ? 'none' : 'fade', // UX-N-030
        // Aktiver Bereich als Akzentfläche mit dunkler Schrift: orange Schrift
        // auf hellem Grund wäre in dieser Größe zu schwach lesbar.
        tabBarActiveTintColor: colors.onAccent,
        tabBarActiveBackgroundColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.text, borderTopWidth: 1 },
        tabBarItemStyle: { borderRadius: RADIUS.flaeche },
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {/* Stundenplan ist seit Etappe 2b (Roadmap-Schritt 5) ein verschachtelter
          Stack (Übersicht + Einrichtung + Kursauswahl) und zeigt seine eigenen
          Kopfzeilen — wie Mensaplan und „Mehr". */}
      <Tabs.Screen
        name="(schedule)"
        options={{ title: t('nav.schedule'), headerShown: false, tabBarIcon: tabIcon('(schedule)') }}
      />
      {/* Mensaplan ist ein verschachtelter Stack (Speiseplan + Mensenauswahl) und
          zeigt seine eigenen Kopfzeilen. */}
      <Tabs.Screen
        name="canteen"
        options={{ title: t('nav.canteen'), headerShown: false, tabBarIcon: tabIcon('canteen') }}
      />
      {/* News ist ein verschachtelter Stack (Liste + Detailansicht) und zeigt
          seine eigenen Kopfzeilen. */}
      <Tabs.Screen
        name="news"
        options={{ title: t('nav.news'), headerShown: false, tabBarIcon: tabIcon('news') }}
      />
      {/* Raum-Bereich ist ein verschachtelter Stack (drei Sichten + Tagesbelegung)
          und zeigt seine eigenen Kopfzeilen. */}
      <Tabs.Screen
        name="rooms"
        options={{ title: t('nav.rooms'), headerShown: false, tabBarIcon: tabIcon('rooms') }}
      />
      <Tabs.Screen
        name="more"
        options={{ title: t('nav.more'), headerShown: false, tabBarIcon: tabIcon('more') }}
      />
    </Tabs>
  );
}
