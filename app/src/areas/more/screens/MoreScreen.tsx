import { Fragment } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useHasAdminRole } from '@/auth/AuthProvider';
import { moreAreasByGroup } from '@/navigation/navMap';
import { useTheme } from '@/theme';
import { Screen } from '@/ui/Screen';

// Sammel-Einstieg „Mehr" (SHELL-F-010): nach Themen gruppierte Liste aller
// Bereiche außerhalb der Tab-Leiste (SHELL-F-090). Bereiche künftiger
// Ausbaustufen erscheinen erst mit ihrer Umsetzung — keine ausgegrauten
// Einträge. Jeder Eintrag ist ein sichtbarer Bedienweg (keine Geste, UX-F-090)
// und ≥ 44 dp hoch (UX-N-020).
export function MoreScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const hatVerwaltungsrolle = useHasAdminRole();
  const ios = Platform.OS === 'ios';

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
          <Text style={[styles.groupHeader, { color: colors.textMuted }]}>
            {t(section.titleKey)}
          </Text>
          <View style={ios ? [styles.groupCard, { backgroundColor: colors.surface }] : undefined}>
            {section.areas.map((area, index) => {
              const isLast = index === section.areas.length - 1;
              return (
                <View
                  key={area.key}
                  style={[
                    styles.rowWrap,
                    ios && styles.rowWrapIos,
                    !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                  ]}
                >
                  {/* `Link` selbst als Textzeile gestalten, nicht `asChild` mit einem
                      `<Text>`-Kind: das Zusammenführen der Stile über die Slot-Mechanik
                      zerlegt das Style-Array und verwirft dabei `color` — im Dunkelmodus
                      erschiene der Eintrag dann dunkel auf dunklem Grund. */}
                  <Link
                    href={area.href}
                    accessibilityRole="link"
                    style={[styles.row, { color: colors.text }]}
                  >
                    {t(area.titleKey)}
                  </Link>
                  {ios ? (
                    <Text
                      style={[styles.chevron, { color: colors.textMuted }]}
                      accessibilityElementsHidden
                      importantForAccessibility="no"
                    >
                      ›
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Fragment>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  groupHeader: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 8,
    paddingHorizontal: 4,
  },
  groupCard: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  rowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowWrapIos: {
    paddingHorizontal: 14,
  },
  row: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 14,
    fontSize: 17,
  },
  chevron: {
    fontSize: 20,
    fontWeight: '600',
  },
});
