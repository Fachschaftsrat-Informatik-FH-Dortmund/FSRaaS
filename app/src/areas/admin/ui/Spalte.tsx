import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/** Die Verwaltung läuft auch in breiten Browserfenstern: Zeilen und Felder begrenzen. */
export function Spalte({ children }: { children: ReactNode }) {
  return <View style={styles.spalte}>{children}</View>;
}

const styles = StyleSheet.create({
  spalte: { flexGrow: 1, width: '100%', maxWidth: 720, gap: 16 },
});
