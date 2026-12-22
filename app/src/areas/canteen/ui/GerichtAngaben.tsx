import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import type { Gericht } from '../api';

// Angaben am Gericht, gemeinsam für Hauptansicht und „Alle Mensen".

/** Allein die Klasse `A` gilt als Klimateller. */
const KLIMATELLER_KLASSE = 'A';

/**
 * Requirement „Gerichtsbezeichnung nach Komponenten gegliedert": die erste
 * Komponente ist der Name, die weiteren sind Beiwerk. Ohne Komponenten steht die
 * Bezeichnung.
 */
export function GerichtName({ gericht: g, style }: { gericht: Gericht; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const [name, ...beiwerk] = g.komponenten && g.komponenten.length > 0 ? g.komponenten : [g.bezeichnung];
  return (
    <View style={[styles.name, style]}>
      <Text style={[styles.bezeichnung, { color: colors.text }]}>{name}</Text>
      {beiwerk.length > 0 ? (
        <Text style={[styles.beiwerk, { color: colors.textMuted }]}>{beiwerk.join(', ')}</Text>
      ) : null}
    </View>
  );
}

/** Requirement „Anzeige der CO₂-Klasse am Gericht", samt Klimateller-Abzeichen. */
export function Co2Angabe({ klasse }: { klasse: Gericht['co2Klasse'] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!klasse) return null;
  return (
    <View style={styles.co2Zeile}>
      <Text style={[styles.co2, { color: colors.textMuted }]}>{t('mensa.co2Klasse', { klasse })}</Text>
      {klasse === KLIMATELLER_KLASSE ? (
        <Text style={[styles.klimateller, { color: colors.text, backgroundColor: colors.surface }]}>
          {t('mensa.klimateller')}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Allergene und Zusatzstoffe unterscheidbar (Requirement „Gerichtsangaben —
 * Kategorie, Bezeichnung, Preise, Zusatzstoffe"): `zusatzstoffe` behält seine
 * umfassende Bedeutung (ADR 0016), also werden die Allergene für die eigene Zeile
 * herausgerechnet, statt sie doppelt zu zeigen.
 */
export function AllergeneZusatzstoffe({ gericht: g }: { gericht: Gericht }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const allergene = g.allergene ?? [];
  const nurZusatzstoffe = (g.zusatzstoffe ?? []).filter((z) => !allergene.includes(z));
  return (
    <>
      {allergene.length > 0 ? (
        <Text style={[styles.klein, { color: colors.textMuted }]}>
          {t('mensa.allergene', { liste: allergene.join(', ') })}
        </Text>
      ) : null}
      {nurZusatzstoffe.length > 0 ? (
        <Text style={[styles.klein, { color: colors.textMuted }]}>
          {t('mensa.zusatzstoffe', { liste: nurZusatzstoffe.join(', ') })}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  name: { gap: 2 },
  bezeichnung: { fontSize: 15, fontWeight: '600' },
  beiwerk: { fontSize: 13 },
  co2Zeile: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  co2: { fontSize: 12 },
  klimateller: {
    fontSize: 11,
    fontWeight: '600',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  klein: { fontSize: 12 },
});
