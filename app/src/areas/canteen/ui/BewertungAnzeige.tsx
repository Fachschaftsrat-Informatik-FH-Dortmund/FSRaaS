import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import { AppSymbol, type SymbolName } from '@/ui/AppSymbol';
import type { Stufe } from '../eigeneBewertungen';

export const STUFEN: readonly Stufe[] = [1, 2, 3];
export const STUFEN_SYMBOLE: Record<Stufe, readonly SymbolName[]> = {
  1: ['daumenRunter'],
  2: ['daumenHoch'],
  3: ['daumenHoch', 'daumenHoch'],
};

export function StufenSymbol({ stufe, size, color }: { stufe: Stufe; size?: number; color?: string }) {
  return (
    <View style={styles.symbole}>
      {STUFEN_SYMBOLE[stufe].map((name, i) => (
        <AppSymbol key={i} name={name} size={size} color={color} />
      ))}
    </View>
  );
}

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
      <StufenSymbol stufe={stufe} />
      <Text style={[styles.text, { color: colors.text }]}>{mittel.anzahl}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  zeile: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5 },
  symbole: { flexDirection: 'row', gap: 2 },
  text: { fontSize: 14, fontVariant: ['tabular-nums'] },
});
