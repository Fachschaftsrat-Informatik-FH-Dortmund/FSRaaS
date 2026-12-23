import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import { AppSymbol } from '@/ui/AppSymbol';
import { Screen } from '@/ui/Screen';

// Requirement „Übersicht der verwendeten Open-Source-Bibliotheken". Die Daten
// erzeugt `npm run lizenzen` aus dem Lockfile (scripts/lizenzen.mjs).

interface Lizenzdaten {
  texte: string[];
  pakete: { name: string; lizenz: string; texte: number[] }[];
}

export function BibliothekenScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [offen, setOffen] = useState<string | null>(null);
  // Erst beim Öffnen auswerten — die Lizenztexte sind groß.
  const daten = useMemo(
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    () => require('../assets/lizenzen.json') as Lizenzdaten,
    [],
  );

  return (
    <Screen tight>
      <FlatList
        data={daten.pakete}
        keyExtractor={(paket) => paket.name}
        extraData={offen}
        ListHeaderComponent={
          <Text style={[styles.hinweis, { color: colors.textMuted }]}>{t('bibliotheken.hinweis')}</Text>
        }
        renderItem={({ item }) => {
          const aufgeklappt = offen === item.name;
          const lizenz = item.lizenz || t('bibliotheken.ohneKennung');
          return (
            <View style={[styles.zeile, { borderBottomColor: colors.border }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${item.name}, ${lizenz}`}
                accessibilityState={{ expanded: aufgeklappt }}
                onPress={() => setOffen(aufgeklappt ? null : item.name)}
                style={styles.kopf}
              >
                <View style={styles.bezeichnung}>
                  <Text style={[styles.name, { color: colors.text }]}>{item.name}</Text>
                  <Text style={[styles.lizenz, { color: colors.textMuted }]}>{lizenz}</Text>
                </View>
                <AppSymbol name={aufgeklappt ? 'hoch' : 'runter'} color={colors.textMuted} />
              </Pressable>
              {aufgeklappt ? (
                <Text selectable style={[styles.text, { color: colors.text }]}>
                  {item.texte.length > 0
                    ? item.texte.map((i) => daten.texte[i]).join('\n\n———\n\n')
                    : t('bibliotheken.ohneText')}
                </Text>
              ) : null}
            </View>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hinweis: { fontSize: 13, paddingBottom: 8 },
  zeile: { borderBottomWidth: 1 },
  kopf: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 8 },
  bezeichnung: { flex: 1 },
  name: { fontSize: 16 },
  lizenz: { fontSize: 13 },
  text: { fontSize: 12, paddingBottom: 12 },
});
