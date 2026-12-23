import type { ReactNode, Ref } from 'react';
import {
  Pressable, StyleSheet, Switch, Text, TextInput, View,
  type StyleProp, type SwitchProps, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';

import { RADIUS, useTheme } from '@/theme';
import { AppSymbol } from './AppSymbol';

// Gemeinsame Bedienelemente der kantigen Gestaltung (Capability
// `ux-and-theming`). Bereiche bauen sie nicht selbst nach.

/** Kästchen einer Mehrfachauswahl — reine Anzeige, die Zeile darum ist bedienbar. */
export function Kaestchen({ an, size = 20 }: { an: boolean; size?: number }) {
  const { colors } = useTheme();
  return (
    <View
      testID={an ? 'kaestchen-an' : 'kaestchen-aus'}
      style={[
        styles.kaestchen,
        { width: size, height: size, borderColor: an ? colors.accent : colors.textMuted },
        an && { backgroundColor: colors.accent },
      ]}
    >
      {an ? <AppSymbol name="haken" size={size - 5} color={colors.onAccent} /> : null}
    </View>
  );
}

/** Marke einer Einfachauswahl. Rund, damit sie sich vom Kästchen unterscheidet. */
export function Auswahlpunkt({ an }: { an: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      testID={an ? 'auswahlpunkt-an' : 'auswahlpunkt-aus'}
      style={[styles.punkt, { borderColor: an ? colors.accent : colors.textMuted }]}
    >
      {an ? <View style={[styles.punktKern, { backgroundColor: colors.accent }]} /> : null}
    </View>
  );
}

/** Schalter in den Farben der App statt in der Voreinstellung der Plattform. */
export function AppSwitch(props: SwitchProps) {
  const { colors, scheme } = useTheme();
  // Immer hell: In der Grundfarbe des Dunkelmodus wäre der Knopf unsichtbar.
  const knopf = scheme === 'dark' ? colors.text : colors.background;
  // Nur im Web: react-native-web färbt den eingeschalteten Knopf sonst türkis.
  const web = { activeThumbColor: knopf } as object;
  return (
    <Switch
      trackColor={{ false: colors.textMuted, true: colors.accent }}
      thumbColor={knopf}
      ios_backgroundColor={colors.textMuted}
      {...web}
      {...props}
    />
  );
}

/**
 * Zeile mit Schalter. Requirement „Ganze Zeile eines Schalters bedienbar": Ein
 * Tipp auf die Beschriftung schaltet ebenso wie einer auf den Schalter. Für den
 * Vorleser ist nur der Schalter ein Bedienelement, sonst käme jede Zeile doppelt.
 */
export function SchaltZeile({
  label,
  hinweis,
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
  children,
  style,
}: {
  label: string;
  hinweis?: string;
  value: boolean;
  onValueChange: (an: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Weitere Bedienelemente zwischen Beschriftung und Schalter. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessible={false}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[styles.schaltZeile, { borderBottomColor: colors.border }, style]}
    >
      <View style={styles.schaltText}>
        <Text style={[styles.schaltLabel, { color: disabled ? colors.textMuted : colors.text }]}>{label}</Text>
        {hinweis ? <Text style={[styles.schaltHinweis, { color: colors.textMuted }]}>{hinweis}</Text> : null}
      </View>
      {children}
      <AppSwitch
        accessibilityLabel={accessibilityLabel ?? label}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
      />
    </Pressable>
  );
}

/**
 * Eingabefeld. Requirement „Eingabehinweise von Eingaben unterscheidbar": Der
 * Platzhalter ist gedämpft, damit er nicht wie ein Wert aussieht.
 */
export function Eingabefeld({ style, ref, ...props }: TextInputProps & { ref?: Ref<TextInput> }) {
  const { colors } = useTheme();
  return (
    <TextInput
      ref={ref}
      placeholderTextColor={colors.textMuted}
      {...props}
      style={[
        styles.eingabe,
        { color: colors.text, borderColor: colors.textMuted, backgroundColor: colors.background },
        style,
      ]}
    />
  );
}

/** Überschrift eines Abschnitts: Normalschreibung mit kräftiger Linie darunter. */
export function Abschnittstitel({
  children,
  style,
  textStyle,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.abschnitt, { borderBottomColor: colors.text }, style]}>
      <Text accessibilityRole="header" style={[styles.abschnittText, { color: colors.text }, textStyle]}>
        {children}
      </Text>
    </View>
  );
}

/**
 * Kräftige Unterkante eines gewählten Feldes. Als eigene Fläche statt als
 * Rahmen: Android zeichnet eine geänderte Rahmenbreite erst beim nächsten
 * Öffnen der Ansicht neu, die Kante fehlte nach dem Antippen.
 */
export function AuswahlKante() {
  const { colors } = useTheme();
  return <View testID="auswahl-kante" pointerEvents="none" style={[styles.auswahlKante, { backgroundColor: colors.text }]} />;
}

const styles = StyleSheet.create({
  auswahlKante: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4 },
  kaestchen: { borderWidth: 2, borderRadius: RADIUS.flaeche, alignItems: 'center', justifyContent: 'center' },
  punkt: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  punktKern: { width: 10, height: 10, borderRadius: 5 },
  schaltZeile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  schaltText: { flex: 1, gap: 2 },
  schaltLabel: { fontSize: 16 },
  schaltHinweis: { fontSize: 13 },
  eingabe: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.bedienelement,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
  },
  abschnitt: { borderBottomWidth: 2, paddingBottom: 4 },
  abschnittText: { fontSize: 16, fontWeight: '700' },
});
