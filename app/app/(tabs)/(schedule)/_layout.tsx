import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { EinblendungChip } from '@/areas/schedule/ui/EinblendungChip';
import { EinrichtungHeaderZugang } from '@/areas/schedule/ui/EinrichtungHeaderZugang';
import { ModulauswahlVerwerfenZugang } from '@/areas/schedule/ui/ModulauswahlVerwerfenZugang';
import { PlanungSpeichernZugang } from '@/areas/schedule/ui/PlanungSpeichernZugang';
import { VerwaltungsblattZugang } from '@/areas/schedule/ui/VerwaltungsblattZugang';
import { WeiterZugang } from '@/areas/schedule/ui/WeiterZugang';
import { iosSheetOptions, nativeStackScreenOptions } from '@/navigation/stackOptions';
import { useTheme } from '@/theme';
import { useReducedMotion } from '@/ui/reducedMotion';

// Requirements „Dauerhafter Zugang zur Einrichtung" und „Ansichts- und
// Verwaltungsblatt in der Kopfzeile": zwei getrennte Kopfzeilen-Symbole der
// Wochenansicht, nebeneinander wie bei `PlanungSpeichernZugang`. Davor steht,
// solange eine Einblendung aktiv ist, der Chip aus dem Requirement „Hinweis
// auf aktive Einblendung in der Kopfzeile".
function WochenansichtKopfzeile() {
  return (
    <View style={[styles.kopfzeilenGruppe, styles.mitChip]}>
      <EinblendungChip />
      <EinrichtungHeaderZugang />
      <VerwaltungsblattZugang />
    </View>
  );
}

// Requirements „Symbol für das Zurücksetzen der Auswahl" und „Weiterführender
// Bedienweg in der Kopfzeile": In der Modulauswahl stehen beide Wege
// nebeneinander — das Zurücksetzen links, der weiterführende Weg rechts außen
// an derselben Stelle wie auf den beiden anderen Schritten.
function ModulauswahlKopfzeile() {
  return (
    <View style={styles.kopfzeilenGruppe}>
      <ModulauswahlVerwerfenZugang />
      <WeiterZugang />
    </View>
  );
}

const styles = StyleSheet.create({
  kopfzeilenGruppe: { flexDirection: 'row' },
  mitChip: { alignItems: 'center' },
});

// Verschachtelter Stack des Stundenplans (SHELL-F-050: Routendateien sind reine
// Re-Exporte aus app/src/areas/schedule). Der Ordnername trägt Klammern
// ((schedule)), damit er selbst nicht zum Pfad beiträgt — `index` darin bleibt
// `/`, wie es `src/navigation/navMap.ts` (href: '/') und der Tab-Platz an
// erster Stelle verlangen (specs/features/schedule/spec.md, Etappe 2b).
// `initialRouteName` legt die Übersicht unter jeden tieferen Einsprung
// (SHELL-F-100), wie im `canteen`- und `more`-Stack.
export const unstable_settings = { initialRouteName: 'index' };

export default function ScheduleLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();

  return (
    <Stack screenOptions={nativeStackScreenOptions({ colors, reducedMotion })}>
      <Stack.Screen
        name="index"
        options={{ title: t('nav.schedule'), headerRight: () => <WochenansichtKopfzeile /> }}
      />
      <Stack.Screen
        name="einrichtung"
        options={{ title: t('schedule.einrichtungTitel'), headerRight: () => <WeiterZugang /> }}
      />
      <Stack.Screen
        name="kurse"
        options={{ title: t('schedule.kurseTitel'), headerRight: () => <ModulauswahlKopfzeile /> }}
      />
      <Stack.Screen
        name="gruppenkennung"
        options={{ title: t('schedule.gruppenkennungTitel'), headerRight: () => <WeiterZugang /> }}
      />
      <Stack.Screen
        name="planung"
        options={{ title: t('schedule.planungTitel'), headerRight: () => <PlanungSpeichernZugang /> }}
      />
      <Stack.Screen
        name="planung-einstellungen"
        options={{ title: t('schedule.planungEinstellungenTitel'), ...iosSheetOptions }}
      />
      <Stack.Screen name="detail" options={{ title: t('schedule.detailTitel'), ...iosSheetOptions }} />
      <Stack.Screen name="pruefungen" options={{ title: t('schedule.pruefungen.titel') }} />
      <Stack.Screen name="export" options={{ title: t('schedule.export.titel') }} />
      <Stack.Screen name="termin" options={{ title: t('schedule.terminTitel') }} />
    </Stack>
  );
}
