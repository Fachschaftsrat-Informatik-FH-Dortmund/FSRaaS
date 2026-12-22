import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

// Requirement „Unterscheidung abgeleiteter Angaben von Quelldaten"
// (Capability `ux-and-theming`): Was die App selbst geschlossen hat, steht in
// jeder Ansicht in einer eigenen, abgesetzten Zeile, je Schluss mit demselben
// Symbol — nie allein über Farbe. Planungsmodus, Wochenansicht und
// Termindetail teilen sich Zeile und Symbole.

export const SCHLUSS_SYMBOL = {
  konflikt: '⚠',
  ausserhalbZeitfenster: '◷',
  feiertag: '⚑',
  gruppenfremd: '◇',
  alternative: '⇄',
  nichtGewaehlt: '○',
  laeuft: '▶',
} as const;

export type SchlussArt = keyof typeof SCHLUSS_SYMBOL;

export function SchlussZeile({ children }: { children: ReactNode }) {
  return (
    <View testID="schlussZeile" style={styles.zeile}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  zeile: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
