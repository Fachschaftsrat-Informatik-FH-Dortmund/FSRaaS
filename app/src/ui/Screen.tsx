import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

/**
 * Grundgerüst jeder Bildschirmkomponente: sicherer Randbereich und
 * themenabhängiger Hintergrund an genau einer Stelle, statt in jedem Screen
 * wiederholt.
 */
export function Screen({
  children,
  scroll = false,
  center = false,
  tight = false,
  ohneKopfzeile = false,
  hideScrollbar = false,
  refreshControl,
}: {
  children: ReactNode;
  scroll?: boolean;
  center?: boolean;
  /** Vertikalen Rollbalken ausblenden — bei Listen mit umrandeten Karten, wo er sonst über den Rand läuft. */
  hideScrollbar?: boolean;
  /** Weniger Abstand nach oben und zwischen den Elementen. */
  tight?: boolean;
  /**
   * Für die Ansicht ohne Kopfzeile darüber: hält den oberen Sicherheitsabstand
   * selbst ein. Sonst trägt ihn die Kopfzeile, und er stünde doppelt darunter.
   */
  ohneKopfzeile?: boolean;
  /** Ziehen zum Aktualisieren; wirkt nur mit `scroll`. */
  refreshControl?: ScrollViewProps['refreshControl'];
}) {
  const { colors } = useTheme();
  const content = [styles.content, tight && styles.tight, center && styles.center];

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.background }]}
      edges={ohneKopfzeile ? ['top', 'left', 'right'] : ['left', 'right']}
    >
      {scroll ? (
        <ScrollView
          style={styles.flex}
          refreshControl={refreshControl}
          contentContainerStyle={content}
          contentInsetAdjustmentBehavior="automatic"
          showsVerticalScrollIndicator={!hideScrollbar}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, content]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  content: { flexGrow: 1, padding: 16, gap: 16 },
  tight: { paddingTop: 8, gap: 10 },
  center: { justifyContent: 'center' },
});
