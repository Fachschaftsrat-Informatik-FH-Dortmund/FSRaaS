import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type ColorValue, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Ionicons, { type IoniconsIconName } from '@react-native-vector-icons/ionicons';

import { useTheme } from '@/theme';

// Requirement „Symbole aus einem Symbolsatz statt Emojis" (Capability
// `ux-and-theming`): EINZIGE Stelle, die einer fachlichen Bedeutung ein Symbol
// zuordnet. Emojis sehen auf jedem Gerät anders aus, folgen weder Farbschema
// noch Schriftgröße und passen nicht zur kantigen Gestaltung. Alle Zeichen
// stammen aus der `-sharp`-Reihe der mitgelieferten Ionicons.

export const SYMBOLE = {
  warnung: 'warning-sharp',
  offline: 'cloud-offline-sharp',
  gesperrt: 'lock-closed-sharp',
  schluessel: 'key-sharp',
  keinZugang: 'ban-sharp',
  zurueckgezogen: 'ban-sharp',
  ankuendigung: 'megaphone-sharp',
  hochschule: 'school-sharp',
  termin: 'calendar-sharp',
  angeheftet: 'pin-sharp',
  ticket: 'ticket-sharp',
  smartphone: 'phone-portrait-sharp',
  imBau: 'construct-sharp',
  haken: 'checkmark-sharp',
  schliessen: 'close-sharp',
  bearbeiten: 'pencil-sharp',
  loeschen: 'trash-sharp',
  hoch: 'chevron-up-sharp',
  runter: 'chevron-down-sharp',
  weiter: 'chevron-forward-sharp',
  plus: 'add-sharp',
  minus: 'remove-sharp',
  aktualisieren: 'refresh-sharp',
  wartet: 'pause-sharp',
  gemeldet: 'flag-sharp',
  naechstgelegen: 'locate-sharp',
  belegt: 'square-sharp',
  frei: 'square-outline',
  daumenHoch: 'thumbs-up-sharp',
  daumenRunter: 'thumbs-down-sharp',
  lieblingsgericht: 'heart-sharp',
  zusatzstoffe: 'flask-sharp',
  uhrzeit: 'time-sharp',
  feiertag: 'flag-sharp',
  gruppenfremd: 'people-sharp',
  alternative: 'swap-horizontal-sharp',
  nichtGewaehlt: 'square-outline',
  laeuft: 'play-sharp',
  pruefung: 'school-sharp',
  links: 'link-sharp',
  einstellungen: 'settings-sharp',
  verwaltung: 'shield-sharp',
} as const satisfies Record<string, IoniconsIconName>;

export type SymbolName = keyof typeof SYMBOLE;

/**
 * Schmückendes Symbol. Für Bildschirmvorleser ausgeblendet: Die Bedeutung steht
 * immer daneben als Text oder in der Beschriftung des Bedienelements.
 */
export function AppSymbol({
  name,
  size = 16,
  color,
  style,
}: {
  name: SymbolName;
  size?: number;
  color?: ColorValue;
  style?: StyleProp<TextStyle>;
}) {
  const { colors } = useTheme();
  return (
    <Ionicons
      testID={`symbol-${name}`}
      name={SYMBOLE[name]}
      size={size}
      color={color ?? colors.text}
      style={style}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}

/** Symbol und Text in einer Zeile; das Symbol übernimmt Farbe und Größe des Texts. */
export function SymbolText({
  symbol,
  children,
  color,
  size = 13,
  textStyle,
  style,
}: {
  symbol: SymbolName;
  children: ReactNode;
  color?: ColorValue;
  size?: number;
  textStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const farbe = color ?? colors.text;
  return (
    <View style={[styles.zeile, style]}>
      <AppSymbol name={symbol} size={size + 2} color={farbe} />
      <Text style={[styles.text, { fontSize: size, color: farbe }, textStyle]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  zeile: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  text: { flexShrink: 1 },
});
