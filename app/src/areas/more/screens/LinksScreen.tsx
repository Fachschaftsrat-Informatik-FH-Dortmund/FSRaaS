import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { logDatenhinweis, logError } from '@/errors/AppError';
import { useTheme } from '@/theme';
import { useAktualisieren } from '@/ui/aktualisieren';
import { Screen } from '@/ui/Screen';
import { AsyncStates } from '@/ui/state/AsyncStates';
import { useLinks, type Link } from '../api';
import { gruppiereLinks, istSicher } from '../links';

// Requirement „Ferngepflegte Liste externer Links und Downloads".
export function LinksScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { query, istAusgangsbestand, rueckfall } = useLinks();
  const [fehlgeschlagen, setFehlgeschlagen] = useState<string | null>(null);

  const { refreshControl, knopf } = useAktualisieren(query.refetch);

  const daten = istAusgangsbestand ? rueckfall : query.data;
  const unsicher = daten?.filter((l) => !istSicher(l.url)).length ?? 0;
  useEffect(() => {
    if (unsicher > 0) logDatenhinweis('links', 'ohne https, nicht geöffnet', unsicher);
  }, [unsicher]);

  const oeffnen = (link: Link) => {
    setFehlgeschlagen(null);
    Linking.openURL(link.url.trim()).catch((error) => {
      logError('links.open', error);
      setFehlgeschlagen(link.bezeichnung);
    });
  };

  return (
    <Screen scroll tight refreshControl={refreshControl}>
      {istAusgangsbestand ? (
        <Text style={[styles.hinweis, { color: colors.textMuted }]}>{t('links.ausgangsbestand')}</Text>
      ) : null}
      {fehlgeschlagen ? (
        <Text accessibilityLiveRegion="polite" style={[styles.hinweis, { color: colors.danger }]}>
          {t('links.oeffnenFehler', { bezeichnung: fehlgeschlagen })}
        </Text>
      ) : null}
      <AsyncStates
        query={istAusgangsbestand
          ? { ...query, data: rueckfall, isPending: false, isError: false, isStale: false }
          : query}
        isEmpty={(links) => links.length === 0}
        emptyTitle={t('links.leerTitel')}
        emptyNextStep={t('links.leerHinweis')}
        emptyAction={knopf}
      >
        {(links) => (
          <View style={styles.liste}>
            {gruppiereLinks(links).map(({ gruppe, links: eintraege }) => (
              <View key={gruppe} style={styles.gruppe}>
                <Text accessibilityRole="header" style={[styles.ueberschrift, { color: colors.textMuted }]}>
                  {gruppe || t('links.ohneGruppe')}
                </Text>
                {eintraege.map((link) => {
                  const sicher = istSicher(link.url);
                  return (
                    <Pressable
                      key={`${link.bezeichnung}|${link.url}`}
                      accessibilityRole="link"
                      accessibilityLabel={sicher ? link.bezeichnung : `${link.bezeichnung}, ${t('links.unsicher')}`}
                      accessibilityState={{ disabled: !sicher }}
                      disabled={!sicher}
                      onPress={() => oeffnen(link)}
                      style={[styles.zeile, { borderColor: colors.border }]}
                    >
                      <Text style={[styles.bezeichnung, { color: sicher ? colors.text : colors.textMuted }]}>
                        {link.bezeichnung}
                      </Text>
                      {sicher ? null : (
                        <>
                          <Text style={[styles.hinweis, { color: colors.textMuted }]}>{link.url}</Text>
                          <Text style={[styles.hinweis, { color: colors.danger }]}>{t('links.unsicher')}</Text>
                        </>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}
            {knopf}
          </View>
        )}
      </AsyncStates>
    </Screen>
  );
}

const styles = StyleSheet.create({
  liste: { gap: 16 },
  gruppe: { gap: 8 },
  ueberschrift: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  zeile: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  bezeichnung: { fontSize: 16 },
  hinweis: { fontSize: 13 },
});
