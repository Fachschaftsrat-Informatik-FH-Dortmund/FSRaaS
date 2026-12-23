import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { RADIUS, useTheme } from '@/theme';
import { useAktualisieren } from '@/ui/aktualisieren';
import { AsyncStates } from '@/ui/state/AsyncStates';
import { useRaumuebersicht } from '../api';
import { raumplanQuelleStand } from '../standAlter';
import { laufendeVeranstaltungen } from '../uebersicht';
import { Karte, Kennung, Zeile, useZeitText } from './bausteine';

// Ansicht laufender Veranstaltungen (Requirements „Ansicht laufender
// Veranstaltungen", „Raum, Bezeichnung und Endzeitpunkt je laufender
// Veranstaltung", „Freitextfeld eines Raumplan-Termins anzeigen",
// „Tagesbelegung aus Übersicht oder laufenden Veranstaltungen öffnen"). Teilt
// die Abfrage „jetzt" mit der Raumübersicht.

export function LaufendSicht() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const zeitText = useZeitText();
  const query = useRaumuebersicht();
  const { refreshControl, knopf } = useAktualisieren(query.refetch);

  return (
    <AsyncStates
      query={query}
      isEmpty={(d) => laufendeVeranstaltungen(d.raeume).length === 0}
      emptyTitle={t('raum.laufendSicht.leerTitel')}
      emptyNextStep={t('raum.laufendSicht.leerHinweis')}
      emptyAction={knopf}
      quelleStand={raumplanQuelleStand(query.data?.standAlter, query.dataUpdatedAt)}
    >
      {(d) => {
        const jetzt = new Date();
        return (
          <ScrollView contentContainerStyle={styles.liste} refreshControl={refreshControl}>
            {laufendeVeranstaltungen(d.raeume).map((v) => (
              <Karte key={`${v.bezeichnung}|${v.beginn}|${v.ende}`}>
                <Text style={[styles.titel, { color: colors.text }]}>
                  {v.bezeichnung || t('raum.ohneBezeichnung')}
                </Text>
                <Zeile text={t('raum.laufendSicht.bis', { zeit: zeitText(new Date(v.ende), jetzt) })} />
                {v.art === 'pruefung' ? <Zeile text={t('raum.pruefung')} gedaempft /> : null}
                {v.note ? <Zeile text={t('raum.notiz', { note: v.note })} gedaempft /> : null}
                <View style={styles.raeume} accessibilityLabel={t('raum.laufendSicht.raeume')}>
                  {v.raeume.map((roomId) => (
                    <Pressable
                      key={roomId}
                      accessibilityRole="button"
                      accessibilityLabel={t('raum.oeffnen', { roomId })}
                      onPress={() => router.push({ pathname: '/rooms/raum/[roomId]', params: { roomId } })}
                      style={({ pressed }) => [styles.raum, { borderColor: colors.text }, pressed && styles.gedrueckt]}
                    >
                      <Kennung roomId={roomId} />
                    </Pressable>
                  ))}
                </View>
              </Karte>
            ))}
            {knopf}
          </ScrollView>
        );
      }}
    </AsyncStates>
  );
}

const styles = StyleSheet.create({
  liste: { paddingBottom: 24 },
  raum: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: RADIUS.bedienelement,
  },
  gedrueckt: { opacity: 0.7 },
  titel: { fontSize: 17, fontWeight: '700' },
  raeume: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
});
