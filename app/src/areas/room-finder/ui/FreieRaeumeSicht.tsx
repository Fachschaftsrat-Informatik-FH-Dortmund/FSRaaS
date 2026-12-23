import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';
import { AppButton, MessageView, SegmentedControl } from '@/ui/primitives';
import { useAktualisieren } from '@/ui/aktualisieren';
import { SymbolText } from '@/ui/AppSymbol';
import { SchaltZeile } from '@/ui/Bedienelemente';
import { AsyncStates, type QueryLike } from '@/ui/state/AsyncStates';
import { useKuratierteRaeume, useLaufwege, useRaumuebersicht } from '../api';
import {
  filterGesetzt,
  freieRaeume,
  OHNE_FILTER,
  type FreierRaum,
  type Groessenfilter,
  type Suchfilter,
} from '../freieRaeume';
import { nachFussweg, type Naehe, type NaherRaum } from '../laufwege';
import { raumplanQuelleStand } from '../standAlter';
import {
  aufMinute,
  DAUERN_STUNDEN,
  STANDARD_DAUER,
  verschiebeStart,
  zeitraumEnde,
  type DauerStunden,
} from '../zeitraum';
import { FreiBisText, Karte, Kopfzeile, kombiniere, Merkmale, useZeitText, Zeile } from './bausteine';
import { BesetztHinweis } from './BesetztMeldung';
import { ReferenzraumEingabe } from './Referenzraum';

// Freie-Raum-Suche (Requirements „Suche nach freien Räumen", „Größenklasse
// anzeigen und filtern", „E-Key-Zugänglichkeit kennzeichnen", „Freizeitpunkt
// eines freien Raums anzeigen", „Raumsuche auf kuratierte Liste beschränken").
// Zeitraum: Beginn in Halbstundenschritten ab jetzt, Dauer 1–4 Stunden
// (Change `raumsuche-app`, design.md).
// Mit Referenzraum wird dasselbe Ergebnis nach Fußweg geordnet (Change
// `naechster-freier-raum`).

const GROESSEN: Groessenfilter[] = ['alle', 'klein', 'mittel', 'gross'];

export function FreieRaeumeSicht() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const zeitText = useZeitText();

  const [start, setStart] = useState(() => aufMinute(new Date()));
  const [dauer, setDauer] = useState<DauerStunden>(STANDARD_DAUER);
  const [filter, setFilter] = useState<Suchfilter>(OHNE_FILTER);
  const [referenz, setReferenz] = useState<string | null>(null);
  const ende = zeitraumEnde(start, dauer);

  const uebersicht = useRaumuebersicht(start.toISOString());
  const kuratiert = useKuratierteRaeume();
  const laufwege = useLaufwege(referenz !== null);
  const frei = kombiniere(uebersicht, kuratiert, (u, k) => freieRaeume(u.raeume, k, start, ende, filter));
  // Ohne Referenzraum hängt die Suche nicht an den Laufwegen.
  const query: QueryLike<{ raeume: FreierRaum[]; naehe: Naehe | null | undefined }> =
    referenz === null
      ? { ...frei, data: frei.data && { raeume: frei.data, naehe: undefined } }
      : kombiniere(frei, laufwege, (raeume, wege) => ({ raeume, naehe: nachFussweg(raeume, wege, referenz) }));

  const { refreshControl, knopf } = useAktualisieren(() =>
    Promise.all([uebersicht.refetch(), kuratiert.refetch(), ...(referenz !== null ? [laufwege.refetch()] : [])]),
  );

  const verschieben = (schritte: number) => setStart((s) => verschiebeStart(s, schritte, new Date()));
  const heute = new Date();

  const allgemeineSuche = () => setReferenz(null);
  const allgemeinKnopf = (
    <AppButton label={t('raum.naehe.allgemeineSuche')} onPress={allgemeineSuche} />
  );
  const leerAktionen = (
    <>
      <AppButton label={t('raum.freiSuche.eineStundeSpaeter')} onPress={() => verschieben(2)} />
      {filterGesetzt(filter) ? (
        <AppButton
          variant="secondary"
          label={t('raum.freiSuche.filterZuruecksetzen')}
          onPress={() => setFilter(OHNE_FILTER)}
        />
      ) : null}
      {knopf}
    </>
  );
  const zeitraumZeile = (
    <Text style={[styles.label, { color: colors.textMuted }]}>
      {t('raum.freiSuche.zeitraum', { von: zeitText(start, heute), bis: zeitText(ende, start) })}
    </Text>
  );
  const karte = (r: FreierRaum, naehe?: NaherRaum) => (
    <Karte
      key={r.roomId}
      label={t('raum.oeffnen', { roomId: r.roomId })}
      onPress={() => router.push({ pathname: '/rooms/raum/[roomId]', params: { roomId: r.roomId } })}
    >
      <Kopfzeile roomId={r.roomId}>
        <FreiBisText freiBis={r.freiBis} schliesszeit={r.freiBisSchliesszeit} bezug={start} />
      </Kopfzeile>
      {naehe?.naechstgelegen ? (
        <SymbolText symbol="naechstgelegen" size={15}>{t('raum.naehe.naechstgelegen')}</SymbolText>
      ) : null}
      {naehe ? (
        <Zeile
          text={
            naehe.istReferenz
              ? t('raum.naehe.referenz')
              : t('raum.naehe.fussweg', { minuten: Math.max(1, Math.round(naehe.minuten)) })
          }
        />
      ) : null}
      <BesetztHinweis anzahl={r.besetztMeldungen} />
      <Merkmale groesse={r.groesse} ekey={r.ekeyZugaenglich} />
    </Karte>
  );

  // Bedienelemente und Ergebnis rollen gemeinsam: Fest stehend füllten sie das
  // halbe Telefon.
  return (
    <ScrollView
      contentContainerStyle={styles.inhalt}
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.steuerung}>
        <ReferenzraumEingabe referenz={referenz} onSetzen={setReferenz} onEntfernen={allgemeineSuche} />
        <Text style={[styles.label, { color: colors.textMuted }]}>{t('raum.freiSuche.beginnLabel')}</Text>
        <View style={styles.reihe}>
          <AppButton variant="secondary" label={t('raum.freiSuche.frueherKurz')} accessibilityLabel={t('raum.freiSuche.frueher')} onPress={() => verschieben(-1)} />
          <Text style={[styles.beginn, { color: colors.text }]} accessibilityRole="text">
            {t('raum.freiSuche.beginn', { zeit: zeitText(start, heute) })}
          </Text>
          <AppButton variant="secondary" label={t('raum.freiSuche.spaeterKurz')} accessibilityLabel={t('raum.freiSuche.spaeter')} onPress={() => verschieben(1)} />
          <AppButton variant="secondary" label={t('raum.freiSuche.jetzt')} onPress={() => setStart(aufMinute(new Date()))} />
        </View>
        <SegmentedControl
          label={t('raum.freiSuche.dauerLabel')}
          options={DAUERN_STUNDEN.map((h) => ({ value: String(h), label: t('raum.freiSuche.dauer', { count: h }) }))}
          value={String(dauer)}
          onChange={(v) => setDauer(Number(v) as DauerStunden)}
        />
        <SegmentedControl
          label={t('raum.freiSuche.groesseFilterLabel')}
          options={GROESSEN.map((g) => ({
            value: g,
            label: g === 'alle' ? t('raum.freiSuche.alleGroessen') : t(`raum.groesse.${g}`),
          }))}
          value={filter.groesse}
          onChange={(groesse) => setFilter((f) => ({ ...f, groesse }))}
        />
        <SchaltZeile
          label={t('raum.freiSuche.nurEkey')}
          value={filter.nurEkey}
          onValueChange={(nurEkey) => setFilter((f) => ({ ...f, nurEkey }))}
        />
      </View>

      <AsyncStates
        query={query}
        // Die Leerzustände der Nähe-Suche stehen unten, sie brauchen eigene Wege.
        isEmpty={(d) => d.naehe === undefined && d.raeume.length === 0}
        emptyTitle={t('raum.freiSuche.leerTitel')}
        emptyNextStep={filterGesetzt(filter) ? t('raum.freiSuche.leerFilterHinweis') : t('raum.freiSuche.leerHinweis')}
        emptyAction={<View style={styles.leerAktionen}>{leerAktionen}</View>}
        quelleStand={raumplanQuelleStand(uebersicht.data?.standAlter, uebersicht.dataUpdatedAt)}
      >
        {({ raeume, naehe }) => {
          if (naehe === null) {
            return (
              <MessageView
                title={t('raum.naehe.keineDatenTitel', { roomId: referenz })}
                body={t('raum.naehe.keineDatenHinweis')}
                action={allgemeinKnopf}
              />
            );
          }
          if (naehe && naehe.raeume.length === 0) {
            return (
              <MessageView
                title={t('raum.naehe.keinNaherTitel')}
                body={t('raum.naehe.keinNaherHinweis', { roomId: referenz })}
                action={
                  <View style={styles.leerAktionen}>
                    {allgemeinKnopf}
                    {leerAktionen}
                  </View>
                }
              />
            );
          }
          return (
            <View style={styles.liste}>
              {zeitraumZeile}
              {naehe ? naehe.raeume.map((r) => karte(r, r)) : raeume.map((r) => karte(r))}
              {naehe && naehe.ohneFussweg > 0 ? (
                <View style={styles.leerAktionen}>
                  <Zeile text={t('raum.naehe.ohneFussweg', { count: naehe.ohneFussweg })} gedaempft />
                  <AppButton variant="secondary" label={t('raum.naehe.allgemeineSuche')} onPress={allgemeineSuche} />
                </View>
              ) : null}
              {knopf}
            </View>
          );
        }}
      </AsyncStates>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  inhalt: { flexGrow: 1 },
  steuerung: { gap: 8, paddingBottom: 8 },
  label: { fontSize: 13 },
  reihe: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  beginn: { flexGrow: 1, textAlign: 'center', fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  leerAktionen: { gap: 8 },
  liste: { paddingBottom: 24 },
});
