import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/theme';
import { AuswahlKante } from '@/ui/Bedienelemente';
import { GlassSurface, useLiquidGlassActive } from '@/ui/GlassSurface';
import type { Weekday } from '../typen';

// Requirement „Wochentagsleiste über die volle Bildschirmbreite": gemeinsame
// Komponente für Wochenansicht und Planungsmodus (design.md, Entscheidung 8).
// `flexDirection: 'row'` mit `flex: 1` je Eintrag statt eines waagerechten
// Scrolls — die Breite verteilt sich gleichmäßig auf die dargestellten Tage,
// unabhängig von ihrer Zahl. Der Inhalt eines Eintrags ist je Bildschirm
// verschieden (`inhalt`), Aufteilung und Mindesthöhe von 44 dp sind es nicht.

export interface WochentagsLeisteEintrag {
  wochentag: Weekday;
  /** Zugängliche Beschriftung des gesamten Eintrags (Requirement „Beschriftung für Bildschirmvorleser"). */
  accessibilityLabel: string;
  inhalt: React.ReactNode;
}

export function WochentagsLeiste({
  eintraege,
  aktiverWochentag,
  onWaehle,
}: {
  eintraege: readonly WochentagsLeisteEintrag[];
  aktiverWochentag: Weekday;
  onWaehle: (wochentag: Weekday) => void;
}) {
  const { colors } = useTheme();
  const glas = useLiquidGlassActive();

  return (
    <GlassSurface
      interactive
      bordered
      fallbackBackground="transparent"
      style={[styles.leiste, glas && styles.leisteIos]}
    >
      {eintraege.map(({ wochentag, accessibilityLabel, inhalt }) => {
        const aktiv = wochentag === aktiverWochentag;
        return (
          <Pressable
            key={wochentag}
            accessibilityRole="tab"
            accessibilityState={{ selected: aktiv }}
            accessibilityLabel={accessibilityLabel}
            onPress={() => onWaehle(wochentag)}
            style={[
              styles.eintrag,
              glas ? styles.eintragIos : { borderColor: colors.border },
              aktiv && { backgroundColor: colors.accent, borderColor: colors.accent },
              aktiv && glas && [styles.eintragAktivIos, { borderBottomColor: colors.text }],
            ]}
          >
            {inhalt}
            {aktiv && !glas ? <AuswahlKante /> : null}
          </Pressable>
        );
      })}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  leiste: { flexDirection: 'row' },
  leisteIos: { borderRadius: 16, padding: 3, gap: 2 },
  eintrag: {
    flex: 1,
    minHeight: 44,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  eintragIos: { borderWidth: 0, borderRadius: 12 },
  // UX-F-070: Der gewählte Tag ist zusätzlich zur Farbfläche an der dickeren
  // unteren Kante erkennbar — die Auswahl hängt nicht allein an der Farbe.
  // Auf Liquid Glass folgt sie als Rahmen der Rundung, sonst zeichnet sie `AuswahlKante`.
  eintragAktivIos: { borderBottomWidth: 4, paddingBottom: StyleSheet.hairlineWidth },
});
