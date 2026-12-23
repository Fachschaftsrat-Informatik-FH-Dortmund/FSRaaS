import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { logError } from '@/errors/AppError';
import { RADIUS, useTheme } from '@/theme';
import { AppButton } from '@/ui/primitives';
import { useScheduleEntries } from '../planStore';
import { useZuletztAbgeglichen } from '../pruefungsAbgleich';
import {
  abgleiche,
  angabenAus,
  raumAngabe,
  usePruefungsbestandZumStand,
  usePruefungsplanStand,
  zeitAngabe,
  type Abweichung,
  type Pruefungstermin,
} from '../pruefungen';

// Requirement „Benachrichtigung bei Prüfungsplan-Aktualisierung". Die
// Wochenansicht hängt diesen Baustein nur ein, wenn eine künftige Prüfung im
// Plan steht — erst damit wird der Änderungszeitpunkt abgefragt. Der Plan wird
// ausschließlich auf ausdrückliches „Übernehmen" geändert. Der Stand gilt erst
// als abgeglichen, wenn nichts betroffen ist oder die Nutzerin den Hinweis mit
// „Verstanden" erledigt — nie nach einem Abruffehler. Ohne
// Berechtigung wird nichts abgefragt und kein Fehler gezeigt (ADR 0022).

export function PruefungsHinweis() {
  return useAuth().istFb4Angehoerig ? <Abgleich /> : null;
}

function Abgleich() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { entries, aktualisieren } = useScheduleEntries();
  const { zuletzt, loaded, merke } = useZuletztAbgeglichen();
  const standQuery = usePruefungsplanStand();
  const stand = standQuery.data ?? null;
  const offen = loaded && stand !== null && stand !== zuletzt ? stand : null;
  const query = usePruefungsbestandZumStand(offen);
  const bestand = offen !== null && query.isFetchedAfterMount && !query.isError ? query.data : undefined;

  const abweichungen = useMemo(
    () => (bestand ? abgleiche(entries, bestand.pruefungen, new Date()) : null),
    [bestand, entries],
  );

  useEffect(() => {
    if (offen !== null && abweichungen?.length === 0) merke(offen);
  }, [offen, abweichungen, merke]);

  const fehler = standQuery.error ?? (offen !== null ? query.error : null);
  useEffect(() => {
    if (fehler) logError('pruefungen.abgleich', fehler);
  }, [fehler]);

  function uebernehmen(id: string, neu: Pruefungstermin) {
    const alt = entries.find((e) => e.id === id);
    const angaben = angabenAus(neu);
    const verschoben = alt?.timeBeginMin !== angaben.timeBeginMin || alt.timeEndMin !== angaben.timeEndMin || alt.gueltigVon !== angaben.gueltigVon;
    // Eine angenommene Überschneidung galt der alten Zeit.
    aktualisieren(id, { ...angaben, ...(verschoben ? { akzeptierteKonflikte: [] } : {}) });
  }

  const kasten = [styles.kasten, { backgroundColor: colors.banner }];
  const text = { color: colors.onBanner, fontVariant: ['tabular-nums' as const] };

  if (offen !== null && query.isError) {
    return (
      <View style={kasten} accessibilityLiveRegion="polite">
        <Text style={text}>{t('schedule.pruefungen.abgleichFehler')}</Text>
        <AppButton variant="secondary" label={t('common.retry')} onPress={() => query.refetch()} />
      </View>
    );
  }
  if (offen === null || !abweichungen || abweichungen.length === 0) return null;

  const angabe = (p: { beginn: string; ende: string; raeume: readonly string[] }) =>
    `${zeitAngabe(t, p.beginn, p.ende)} · ${raumAngabe(t, p.raeume)}`;

  const zeilen = (a: Abweichung) => [
    t(`schedule.pruefungen.${a.art}`, { titel: a.eintrag.bezeichnung }),
    t('schedule.pruefungen.bisher', { angaben: angabe(a.eintrag) }),
    ...(a.art === 'geaendert' ? [t('schedule.pruefungen.neu', { angaben: angabe(a.neu) })] : []),
    ...(a.art === 'mehrdeutig'
      ? a.kandidaten.map((k) => t('schedule.pruefungen.kandidat', { angaben: angabe(k) }))
      : []),
  ];

  return (
    <View style={kasten} accessibilityLiveRegion="polite">
      {abweichungen.map((a) => (
        <View key={a.eintrag.id} style={styles.abweichung}>
          {zeilen(a).map((zeile) => (
            <Text key={zeile} style={text}>
              {zeile}
            </Text>
          ))}
          {a.art === 'geaendert' ? (
            <AppButton
              variant="secondary"
              label={t('schedule.pruefungen.aenderungUebernehmen')}
              onPress={() => uebernehmen(a.eintrag.id, a.neu)}
            />
          ) : null}
        </View>
      ))}
      <AppButton variant="secondary" label={t('schedule.pruefungen.verstanden')} onPress={() => merke(offen)} />
    </View>
  );
}

const styles = StyleSheet.create({
  kasten: { padding: 12, borderRadius: RADIUS.flaeche, gap: 8 },
  abweichung: { gap: 4 },
});
