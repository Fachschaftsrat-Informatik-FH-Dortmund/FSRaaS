import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import { useAktualisieren } from '@/ui/aktualisieren';
import { Abschnittstitel } from '@/ui/Bedienelemente';
import { Screen } from '@/ui/Screen';
import { AsyncStates, type QueryLike } from '@/ui/state/AsyncStates';
import { useMensen, useSpeisepläne, type Gericht } from '../api';
import { useGerichtFilter, type GerichtKennzeichen } from '../filter';
import { useBewertungen, type Bewertungsuebersicht } from '../bewertungen';
import { gerichtZiel } from '../gerichtRoute';
import { BewertungAnzeige } from '../ui/BewertungAnzeige';
import { gruppiereNachKategorie } from '../consolidate';
import { formatDatum } from '../datum';
import { preisText } from '../preise';
import { AllergeneZusatzstoffe, Co2Angabe, GerichtName, Kennzeichnungen } from '../ui/GerichtAngaben';
import { isoHeute } from '../tageswahl';
import { AnkerListe } from '@/ui/AnkerListe';

// MENSA-F-130 bis F-150: Ansicht aller vom Backend gelieferten Mensen für den aus
// der Hauptansicht übernommenen Tag, nach Mensa getrennt untereinander mit
// derselben Ankernavigation wie die Hauptansicht (MENSA-F-016/F-017/F-019).
// Reine Leseansicht — ändert weder Mensaauswahl noch Reihenfolge (MENSA-F-150);
// ein Antippen öffnet die Detailansicht des Gerichts.
// Alle drei Preise unabhängig von der Preisgruppe (MENSA-F-230); Gerichte mit
// festgelegter Filtervorgabe ausgegraut statt ausgeblendet (MENSA-F-210).

export function CanteenAllScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ datum?: string }>();
  const datum = typeof params.datum === 'string' && params.datum ? params.datum : isoHeute();

  const { mensen } = useMensen();
  const ids = useMemo(() => mensen.map((m) => m.id), [mensen]);
  const ergebnisse = useSpeisepläne(ids, datum);
  const { betroffen } = useGerichtFilter();
  const { karte: uebersichten, neuLaden: bewertungenNeuLaden } = useBewertungen(ids, datum);
  const router = useRouter();

  const abschnitte = ids
    .map((id, i) => ({
      id,
      name: mensen.find((m) => m.id === id)?.name ?? id,
      gerichte: ergebnisse[i]?.data?.gerichte ?? [],
    }))
    // Mensen ohne Angebot am Tag auslassen (MENSA-F-140).
    .filter((a) => a.gerichte.length > 0);

  const irgendwasGeladen = ergebnisse.some((r) => r.data !== undefined);
  const aktualisierteMs = ergebnisse
    .filter((r) => r.data !== undefined && r.dataUpdatedAt > 0)
    .map((r) => r.dataUpdatedAt);

  const aggregat: QueryLike<{ abschnitte: typeof abschnitte }> = {
    data: irgendwasGeladen ? { abschnitte } : undefined,
    isPending: ergebnisse.length > 0 && ergebnisse.every((r) => r.isPending),
    isError: ergebnisse.length > 0 && ergebnisse.every((r) => r.isError) && !irgendwasGeladen,
    isFetching: ergebnisse.some((r) => r.isFetching),
    isStale: ergebnisse.some((r) => r.isStale),
    error: ergebnisse.find((r) => r.isError)?.error ?? null,
    dataUpdatedAt: aktualisierteMs.length > 0 ? Math.min(...aktualisierteMs) : 0,
    refetch: () => Promise.all(ergebnisse.map((r) => r.refetch())),
  };

  const { colors } = useTheme();
  const { refreshControl, knopf } = useAktualisieren(() => {
    bewertungenNeuLaden();
    return aggregat.refetch();
  });

  return (
    <Screen tight>
      <Text style={[styles.datum, { color: colors.textMuted }]}>{formatDatum(datum, t)}</Text>
      <AsyncStates
        query={aggregat}
        isEmpty={(d) => d.abschnitte.length === 0}
        emptyTitle={t(datum === isoHeute() ? 'mensa.keinAngebotTitel' : 'mensa.keinAngebotAndererTagTitel')}
        emptyNextStep={t('mensa.alleMensenLeerHinweis')}
        emptyAction={knopf}
      >
        {(d) => (
          <AnkerListe
            chips={d.abschnitte.map((a) => ({ id: a.id, titel: a.name }))}
            contentContainerStyle={styles.liste}
            scrollProps={{ refreshControl, showsVerticalScrollIndicator: false }}
            fuss={knopf}
            abschnitte={d.abschnitte.map((a) => ({
              id: a.id,
              inhalt: (
                <MensaAbschnitt
                  name={a.name}
                  gerichte={a.gerichte}
                  betroffen={betroffen}
                  uebersichten={uebersichten}
                  onOeffnen={(g) => router.push(gerichtZiel(g.schluessel, a.id, datum))}
                />
              ),
            }))}
          />
        )}
      </AsyncStates>
    </Screen>
  );
}

function MensaAbschnitt({
  name,
  gerichte,
  betroffen,
  uebersichten,
  onOeffnen,
}: {
  name: string;
  gerichte: Gericht[];
  betroffen: (g: GerichtKennzeichen) => boolean;
  uebersichten: Map<string, Bewertungsuebersicht>;
  onOeffnen: (g: Gericht) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const gruppen = useMemo(() => gruppiereNachKategorie(gerichte), [gerichte]);

  return (
    <View style={styles.abschnitt}>
      <Text style={[styles.mensaName, { color: colors.text }]}>{name}</Text>
      {gruppen.map(({ kategorie, gerichte: gs }) => (
        <View key={kategorie || ' ohne'} style={styles.gruppe}>
          {kategorie ? <Abschnittstitel>{kategorie}</Abschnittstitel> : null}
          {gs.map((g, i) => {
            const istBetroffen = betroffen(g);
            const uebersicht = uebersichten.get(g.schluessel);
            return (
              <Pressable
                key={`${g.schluessel}-${i}`}
                accessibilityRole="button"
                onPress={() => onOeffnen(g)}
                style={[
                  styles.zeile,
                  { borderBottomColor: colors.border },
                  istBetroffen && styles.ausgegraut,
                ]}
                accessibilityHint={
                  istBetroffen ? t('mensa.durchFilterBetroffen') : t('bewertung.oeffnenHinweis')
                }
              >
                <GerichtName gericht={g} />
                {uebersicht ? <BewertungAnzeige mittel={uebersicht.gesamt} /> : null}
                <Kennzeichnungen gericht={g} />
                <Co2Angabe klasse={g.co2Klasse} />
                <Text style={[styles.preise, { color: colors.text }]}>
                  {t('mensa.preise', {
                    studierende: preisText(g.preisStudierende),
                    mitarbeitende: preisText(g.preisMitarbeitende),
                    gaeste: preisText(g.preisGaeste),
                  })}
                </Text>
                <AllergeneZusatzstoffe gericht={g} />
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  datum: { fontSize: 15, fontWeight: '600' },
  liste: { gap: 20, paddingBottom: 24 },
  abschnitt: { gap: 8 },
  mensaName: { fontSize: 20, fontWeight: '700' },
  gruppe: { gap: 0 },
  zeile: { borderBottomWidth: 1, paddingVertical: 12, gap: 4 },
  ausgegraut: { opacity: 0.4 },
  preise: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
