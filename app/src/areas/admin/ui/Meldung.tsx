import { StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme';

/**
 * Rückmeldung der Verwaltung als Text im Bildschirm — `Alert` wird im Web-Export
 * nicht angezeigt (Requirement „Gleicher Funktionsumfang in App und
 * Weboberfläche").
 */
export function Meldung({ text, fehler = false }: { text: string; fehler?: boolean }) {
  const { colors } = useTheme();
  return (
    <Text
      style={[styles.meldung, { color: fehler ? colors.danger : colors.text }]}
      accessibilityLiveRegion="polite"
    >
      {fehler ? '⚠ ' : ''}
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  meldung: { fontSize: 14 },
});
