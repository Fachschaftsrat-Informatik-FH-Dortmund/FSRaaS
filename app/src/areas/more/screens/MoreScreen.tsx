import { Fragment } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useHasAdminRole } from '@/auth/AuthProvider';
import { moreAreasByGroup } from '@/navigation/navMap';
import { useTheme } from '@/theme';
import { AppSymbol, type SymbolName } from '@/ui/AppSymbol';
import { Abschnittstitel } from '@/ui/Bedienelemente';
import { Screen } from '@/ui/Screen';

const SYMBOL_JE_BEREICH: Record<string, SymbolName> = {
  ticket: 'ticket',
  links: 'links',
  settings: 'einstellungen',
  admin: 'verwaltung',
};

// Sammel-Einstieg „Mehr" (SHELL-F-010): nach Themen gruppierte Liste aller
// Bereiche außerhalb der Tab-Leiste (SHELL-F-090). Bereiche künftiger
// Ausbaustufen erscheinen erst mit ihrer Umsetzung — keine ausgegrauten
// Einträge. Jeder Eintrag ist ein sichtbarer Bedienweg (keine Geste, UX-F-090)
// und ≥ 44 dp hoch (UX-N-020).
export function MoreScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const hatVerwaltungsrolle = useHasAdminRole();

  // ADMIN-F-020: Der Verwaltungsbereich ist nur mit mindestens einer
  // Verwaltungsrolle überhaupt sichtbar. Das Ausblenden ersetzt nicht die
  // serverseitige Ablehnung (ADMIN-F-010) — es ist eine Darstellungsfrage.
  const sichtbareGruppen = moreAreasByGroup()
    .map((section) => ({
      ...section,
      areas: section.areas.filter((area) => area.key !== 'admin' || hatVerwaltungsrolle),
    }))
    .filter((section) => section.areas.length > 0);

  return (
    <Screen scroll tight hideScrollbar>
      {sichtbareGruppen.map((section) => (
        <Fragment key={section.group}>
          <Abschnittstitel style={styles.titel}>{t(section.titleKey)}</Abschnittstitel>
          <View>
            {section.areas.map((area) => (
              <View key={area.key} style={[styles.linie, { borderBottomColor: colors.border }]}>
                {/* `asChild` mit `Pressable`, damit die ganze Zeile samt Symbolen
                    bedienbar ist. Die Textfarbe steht am inneren `<Text>`: An den
                    `Link` gehängte Stile verlieren beim Zusammenführen `color`. */}
                <Link href={area.href} asChild>
                  <Pressable accessibilityRole="link" style={styles.row}>
                    <AppSymbol name={SYMBOL_JE_BEREICH[area.key] ?? 'weiter'} size={22} />
                    <Text style={[styles.text, { color: colors.text }]}>{t(area.titleKey)}</Text>
                    <AppSymbol name="weiter" size={18} color={colors.textMuted} />
                  </Pressable>
                </Link>
              </View>
            ))}
          </View>
        </Fragment>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  titel: { marginTop: 8 },
  linie: { borderBottomWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 12 },
  text: { flex: 1, fontSize: 18 },
});
