import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';
import { SymbolText } from '@/ui/AppSymbol';

/**
 * Rückmeldung der Verwaltung als Text im Bildschirm — `Alert` wird im Web-Export
 * nicht angezeigt (Requirement „Gleicher Funktionsumfang in App und
 * Weboberfläche").
 */
export function Meldung({ text, fehler = false }: { text: string; fehler?: boolean }) {
  const { colors } = useTheme();
  return (
    <View accessibilityLiveRegion="polite">
      {fehler ? (
        <SymbolText symbol="warnung" color={colors.danger} size={14}>
          {text}
        </SymbolText>
      ) : (
        <Text style={[styles.meldung, { color: colors.text }]}>{text}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  meldung: { fontSize: 14 },
});
