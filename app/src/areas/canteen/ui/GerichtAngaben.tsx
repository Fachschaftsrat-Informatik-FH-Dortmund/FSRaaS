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
export function GerichtName({
  gericht: g,
  style,
  gross = false,
}: {
  gericht: Gericht;
  style?: StyleProp<ViewStyle>;
  gross?: boolean;
}) {
  const { colors } = useTheme();
  const [name, ...beiwerk] = g.komponenten && g.komponenten.length > 0 ? g.komponenten : [g.bezeichnung];
  return (
    <View style={[styles.name, style]}>
      <Text style={[styles.bezeichnung, gross && styles.gross, { color: colors.text }]}>{name}</Text>
      {beiwerk.length > 0 ? (
        <Text style={[styles.beiwerk, { color: colors.textMuted }]}>{beiwerk.join(', ')}</Text>
      ) : null}
    </View>
  );
}

/**
 * Die Quelle führt „Klimateller" auch als Kennzeichnung. Bei der besten Klasse
 * trägt ihn schon die CO₂-Angabe, sonst stünde er doppelt am Gericht.
 */
export function useKennzeichnungen(g: Gericht): string[] {
  const { t } = useTranslation();
  const liste = g.kennzeichnungen ?? [];
  if (g.co2Klasse !== KLIMATELLER_KLASSE) return liste;
  const doppelt = new Set([t('mensa.klimateller'), 'Klimateller', 'Climate plate'].map((n) => n.toLowerCase()));
  return liste.filter((k) => !doppelt.has(k.toLowerCase()));
}

export function Kennzeichnungen({ gericht }: { gericht: Gericht }) {
  const { colors } = useTheme();
  const liste = useKennzeichnungen(gericht);
  if (liste.length === 0) return null;
  return <Text style={[styles.kennzeichnungen, { color: colors.textMuted }]}>{liste.join(' · ')}</Text>;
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
        <Text style={[styles.klimateller, { color: colors.text }]}>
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
  gross: { fontSize: 24, lineHeight: 30 },
  bezeichnung: { fontSize: 17, fontWeight: '700' },
  beiwerk: { fontSize: 13 },
  co2Zeile: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  co2: { fontSize: 12 },
  klimateller: { fontSize: 12, fontWeight: '700' },
  kennzeichnungen: { fontSize: 13 },
  klein: { fontSize: 12 },
});
