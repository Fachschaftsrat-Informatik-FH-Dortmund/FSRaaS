import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { RADIUS, useTheme } from '@/theme';
import { describeAge } from '@/ui/state/dataAge';

/**
 * Requirement „Letzter Stand des Lehrangebots bei Ausfall": nennt den Zeitpunkt
 * des gezeigten Stands; ohne Zeitpunkt ist der Stand aktuell und nichts zu sagen.
 */
export function StandHinweis({ zeitpunkt }: { zeitpunkt: number | null | undefined }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (zeitpunkt === null || zeitpunkt === undefined) return null;
  const alter = describeAge(zeitpunkt);
  return (
    <View style={[styles.hinweis, { backgroundColor: colors.banner }]}>
      <Text style={[styles.hinweisText, { color: colors.onBanner }]}>
        {`${t('schedule.studiengaengeAltHinweis')} — ${t('dataAge.prefix')} ${t(alter.key, { count: alter.count })}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hinweis: { padding: 10, borderRadius: RADIUS.flaeche },
  hinweisText: { fontSize: 13 },
});
