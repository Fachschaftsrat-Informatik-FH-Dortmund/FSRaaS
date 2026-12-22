import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import type { Stufe } from '../eigeneBewertungen';

export const STUFEN: readonly Stufe[] = [1, 2, 3];
export const STUFEN_SYMBOL: Record<Stufe, string> = { 1: '👎', 2: '👍', 3: '👍👍' };

/**
 * Gerundete Stufe als Symbol mit Anzahl (Requirement „Anzeige von
 * Gesamtbewertung und Bewertungsanzahl in der Übersicht"). Reine Anzeige.
 */
export function BewertungAnzeige({ mittel }: { mittel: { durchschnitt: number; anzahl: number } }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const stufe = Math.min(3, Math.max(1, Math.round(mittel.durchschnitt))) as Stufe;
  return (
    <View
      accessible
      accessibilityLabel={t('bewertung.vorlesen', { stufe: t(`bewertung.stufe.${stufe}`), count: mittel.anzahl })}
      style={styles.zeile}
    >
      <Text style={[styles.text, { color: colors.text }]}>{`${STUFEN_SYMBOL[stufe]} ${mittel.anzahl}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  zeile: { alignSelf: 'flex-start' },
  text: { fontSize: 14 },
});
