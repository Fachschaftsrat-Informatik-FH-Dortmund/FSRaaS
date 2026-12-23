import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { SymbolName } from '@/ui/AppSymbol';

// Requirement „Unterscheidung abgeleiteter Angaben von Quelldaten"
// (Capability `ux-and-theming`): Was die App selbst geschlossen hat, steht in
// jeder Ansicht in einer eigenen, abgesetzten Zeile, je Schluss mit demselben
// Symbol — nie allein über Farbe. Planungsmodus, Wochenansicht und
// Termindetail teilen sich Zeile und Symbole.

export const SCHLUSS_SYMBOL = {
  konflikt: 'warnung',
  ausserhalbZeitfenster: 'uhrzeit',
  feiertag: 'feiertag',
  gruppenfremd: 'gruppenfremd',
  alternative: 'alternative',
  nichtGewaehlt: 'nichtGewaehlt',
  laeuft: 'laeuft',
} as const satisfies Record<string, SymbolName>;

export type SchlussArt = keyof typeof SCHLUSS_SYMBOL;

export function SchlussZeile({ children }: { children: ReactNode }) {
  return (
    <View testID="schlussZeile" style={styles.zeile}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  zeile: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 },
});
