import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { NurFuerBerechtigte } from '@/auth/NurFuerBerechtigte';
import { PRUEFUNGSABRUF_TAKT } from '@/cache/ttl';
import { AppError } from '@/errors/AppError';
import { useTheme } from '@/theme';
import { AppButton, MessageView } from '@/ui/primitives';
import { useAktualisieren } from '@/ui/aktualisieren';
import { Screen } from '@/ui/Screen';
import { AsyncStates } from '@/ui/state/AsyncStates';
import { useScheduleEntries } from '../planStore';
import { merkeAbgeglichen } from '../pruefungsAbgleich';
import {
  CODE_KEIN_BESTAND,
  alsPlanEintrag,
  istImPlan,
  pruefungenZuVeranstaltungen,
  raumAngabe,
  suchePruefungen,
  usePruefungsbestand,
  zeitAngabe,
  type Pruefungstermin,
  type Vollstaendigkeit,
} from '../pruefungen';

// Bildschirm „Prüfungen" (Requirement „Auswahl aus dem offiziellen
// Prüfungsplan"): ohne Suchtext die Prüfungen zu den Veranstaltungen des
// Plans, mit Suchtext alle Treffer im Bestand — auch Nachholprüfungen.

/** `YYYY-MM-DD` als `TT.MM.JJJJ`. */
function datumText(iso: string): string {
  return iso.split('-').reverse().join('.');
}

export function PruefungenScreen() {
  return (
    <NurFuerBerechtigte>
      <Pruefungsauswahl />
    </NurFuerBerechtigte>
  );
}

function Pruefungsauswahl() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ suche?: string }>();
  const [suche, setSuche] = useState(params.suche ?? '');
  const query = usePruefungsbestand();
  const { entries, loaded, hinzufuegen, entfernen } = useScheduleEntries();

  const { refreshControl, knopf } = useAktualisieren(query.refetch);

  const keinBestand =
    query.isError && query.data === undefined && AppError.from(query.error).code === CODE_KEIN_BESTAND;
  // Wie in der Raumsuche: veraltet ist, was beim Abruf älter als der Takt war.
  const quelleStand = {
    zeitpunkt: query.data?.standAlter.abgerufenAm,
    maxAlterMs: PRUEFUNGSABRUF_TAKT + Math.max(0, Date.now() - query.dataUpdatedAt),
    hinweis: 'schedule.pruefungen.standVeraltet',
  };

  function uebernehmen(p: Pruefungstermin) {
    // Die Liste kann aus einem älteren Zwischenspeicher stammen als der gemerkte
    // Abgleichsstand. Geleert vergleicht der nächste Abgleich die Inhalte: ohne
    // Änderung entsteht kein Hinweis, eine veraltete Übernahme fällt auf.
    merkeAbgeglichen(null);
    hinzufuegen(alsPlanEintrag(p));
  }

  return (
    <Screen scroll tight refreshControl={refreshControl}>
      <TextInput
        value={suche}
        onChangeText={setSuche}
        accessibilityLabel={t('schedule.pruefungen.sucheLabel')}
        placeholder={t('schedule.pruefungen.suchePlatzhalter')}
        placeholderTextColor={colors.textMuted}
        autoCorrect={false}
        style={[styles.suche, { color: colors.text, borderColor: colors.border }]}
      />
      {query.data ? <Unvollstaendig angabe={query.data.vollstaendigkeit} /> : null}
      {keinBestand ? (
        <MessageView
          symbol="◷"
          title={t('schedule.pruefungen.keinBestandTitel')}
          body={t('schedule.pruefungen.keinBestandHinweis')}
          action={<AppButton label={t('common.retry')} onPress={() => query.refetch()} />}
        />
      ) : (
        <AsyncStates query={query} emptyNextStep={t('schedule.pruefungen.leer')} quelleStand={quelleStand}>
          {(bestand) => {
            const mitSuche = suche.trim() !== '';
            const liste = mitSuche
              ? suchePruefungen(bestand.pruefungen, suche)
              : pruefungenZuVeranstaltungen(bestand.pruefungen, entries);
            return (
              <View style={styles.liste}>
                {!mitSuche ? (
                  <Text accessibilityRole="header" style={[styles.ueberschrift, { color: colors.text }]}>
                    {t('schedule.pruefungen.zuVeranstaltungen')}
                  </Text>
                ) : null}
                {liste.length === 0 ? (
                  <Text style={{ color: colors.textMuted }}>
                    {t(mitSuche ? 'schedule.pruefungen.keineTreffer' : 'schedule.pruefungen.keineEigenen')}
                  </Text>
                ) : null}
                {liste.map((p) => {
                  const eintrag = istImPlan(entries, p);
                  return (
                    <View
                      key={`${p.modulnummer ?? ''}|${p.bezeichnung}|${p.beginn}|${p.ende}`}
                      style={[styles.zeile, { borderColor: colors.border }]}
                    >
                      <Text style={[styles.titel, { color: colors.text }]}>{p.bezeichnung}</Text>
                      {p.modulnummer ? (
                        <Text style={{ color: colors.textMuted }}>
                          {t('schedule.kurseModul', { modul: p.modulnummer })}
                        </Text>
                      ) : null}
                      <Text style={{ color: colors.text }}>{zeitAngabe(t, p.beginn, p.ende)}</Text>
                      <Text style={{ color: colors.text }}>{raumAngabe(t, p.raeume)}</Text>
                      <AppButton
                        variant="secondary"
                        disabled={!loaded}
                        label={t(eintrag ? 'schedule.pruefungen.entfernen' : 'schedule.pruefungen.uebernehmen')}
                        onPress={() => (eintrag ? entfernen(eintrag.id) : uebernehmen(p))}
                      />
                    </View>
                  );
                })}
                {knopf}
              </View>
            );
          }}
        </AsyncStates>
      )}
    </Screen>
  );
}

function Unvollstaendig({ angabe }: { angabe: Vollstaendigkeit }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Text style={[styles.hinweis, { color: colors.onBanner, backgroundColor: colors.banner }]}>
      {t('schedule.pruefungen.unvollstaendig', {
        prozent: Math.round(angabe.abdeckungAnteil * 100),
        datum: datumText(angabe.abdeckungGemessenAm),
      })}
    </Text>
  );
}

const styles = StyleSheet.create({
  suche: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, minHeight: 44 },
  hinweis: { padding: 12, borderRadius: 8, fontSize: 13 },
  liste: { gap: 8, paddingBottom: 24 },
  ueberschrift: { fontSize: 17, fontWeight: '700' },
  zeile: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 4 },
  titel: { fontSize: 16, fontWeight: '700' },
});
