import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { useConsent } from '@/consent/ConsentProvider';
import { logError } from '@/errors/AppError';
import { RADIUS, useTheme } from '@/theme';
import { AppSymbol } from '@/ui/AppSymbol';
import { Abschnittstitel } from '@/ui/Bedienelemente';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { AppButton, MessageView } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { AsyncStates } from '@/ui/state/AsyncStates';
import { versucheErneut, verwirf, type WarteschlangenEintrag } from '@/state/schreibwarteschlange';
import { useQueryClient } from '@tanstack/react-query';
import { useSpeiseplan, type Gericht } from '../api';
import { leseBenachrichtigungEin } from '../benachrichtigungEinstellung';
import { useBewertungen, useEigeneBewertung, useEigeneBewertungenAbgleich } from '../bewertungen';
import { ART_LOESCHEN, type BewertungsAuftrag, type Stufe } from '../eigeneBewertungen';
import { dekodiere } from '../gerichtRoute';
import { benachrichtigungBerechtigungAnfragen, benachrichtigungErlaubt } from '../notifications';
import { preisFuer, preisText } from '../preise';
import { priceGroups } from '../priceGroup';
import {
  fuehreLieblingsgerichtAbgleichAus,
  lieblingsgerichtAbgleichRegistrieren,
} from '../registerBackgroundTask';
import { isoHeute } from '../tageswahl';
import { BewertungAnzeige, STUFEN, StufenSymbol } from '../ui/BewertungAnzeige';
import { AllergeneZusatzstoffe, Co2Angabe, GerichtName, Kennzeichnungen } from '../ui/GerichtAngaben';

// Detailansicht eines Gerichts (Capability `canteen-ratings`, Requirements
// „Detailansicht mit tagesaktueller Durchschnittsbewertung" und „Eingabe der
// eigenen Bewertung ausschließlich in der Detailansicht").

export function GerichtScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ schluessel?: string; mensa?: string; datum?: string }>();
  const schluessel = dekodiere(params.schluessel);
  const mensaId = dekodiere(params.mensa);
  const datum = typeof params.datum === 'string' && params.datum ? params.datum : isoHeute();
  const plan = useSpeiseplan(mensaId ?? undefined, datum);
  const gericht = plan.data?.gerichte.find((g) => g.schluessel === schluessel);

  const leer = (
    <MessageView title={t('bewertung.nichtImPlanTitel')} body={t('bewertung.nichtImPlanHinweis')} />
  );
  if (!schluessel || !mensaId) return <Screen center>{leer}</Screen>;

  return (
    <Screen scroll>
      <AsyncStates query={plan} isEmpty={() => false} emptyNextStep={t('bewertung.nichtImPlanHinweis')}>
        {() => (gericht ? <Inhalt gericht={gericht} mensaId={mensaId} datum={datum} /> : leer)}
      </AsyncStates>
    </Screen>
  );
}

function Inhalt({ gericht: g, mensaId, datum }: { gericht: Gericht; mensaId: string; datum: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.inhalt}>
      <View style={styles.block}>
        <GerichtName gericht={g} gross />
        <Kennzeichnungen gericht={g} />
        <Co2Angabe klasse={g.co2Klasse} />
        <View
          accessible
          accessibilityLabel={t('mensa.preise', {
            studierende: preisText(g.preisStudierende),
            mitarbeitende: preisText(g.preisMitarbeitende),
            gaeste: preisText(g.preisGaeste),
          })}
          style={[styles.preise, { borderColor: colors.border }]}
        >
          {priceGroups.map((gruppe) => (
            <View key={gruppe} style={styles.preisSpalte}>
              <Text style={[styles.preis, { color: colors.text }]}>{preisText(preisFuer(g, gruppe))}</Text>
              <Text style={[styles.preisGruppe, { color: colors.textMuted }]}>{t(`priceGroup.${gruppe}`)}</Text>
            </View>
          ))}
        </View>
        <AllergeneZusatzstoffe gericht={g} />
      </View>
      <Gemeinschaft schluessel={g.schluessel} mensaId={mensaId} datum={datum} />
      <Eigene gericht={g} />
    </View>
  );
}

function Gemeinschaft({ schluessel, mensaId, datum }: { schluessel: string; mensaId: string; datum: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { karte, fehler, offline, laedt, neuLaden } = useBewertungen([mensaId], datum);
  const uebersicht = karte.get(schluessel);
  const hinweis = (text: string) => <Text style={[styles.klein, { color: colors.textMuted }]}>{text}</Text>;

  return (
    <View style={styles.block}>
      <Abschnittstitel>{t('bewertung.titel')}</Abschnittstitel>
      {fehler ? (
        <>
          {hinweis(t('bewertung.ladefehler'))}
          <AppButton variant="secondary" label={t('common.retry')} onPress={neuLaden} />
        </>
      ) : offline ? (
        hinweis(t('bewertung.offline'))
      ) : laedt ? (
        hinweis(t('bewertung.laden'))
      ) : uebersicht ? (
        <>
          <View style={styles.reihe}>
            <Text style={{ color: colors.text }}>{t('bewertung.gesamt')}</Text>
            <BewertungAnzeige mittel={uebersicht.gesamt} />
          </View>
          <View style={styles.reihe}>
            <Text style={{ color: colors.text }}>{t('bewertung.heute')}</Text>
            {uebersicht.heute ? <BewertungAnzeige mittel={uebersicht.heute} /> : hinweis(t('bewertung.keineHeute'))}
          </View>
        </>
      ) : (
        hinweis(t('bewertung.keine'))
      )}
    </View>
  );
}

/** Text eines endgültig gescheiterten Auftrags. */
function fehlerSchluessel(e: WarteschlangenEintrag): string {
  if (e.fehler?.code === 'bereits_bewertet') return 'bewertung.fehler.bereitsBewertet';
  if (e.fehler?.code === 'anderes_konto') return 'bewertung.fehler.anderesKonto';
  return e.art === ART_LOESCHEN ? 'bewertung.fehler.loeschen' : 'bewertung.fehler.uebertragen';
}

function Eigene({ gericht: g }: { gericht: Gericht }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const client = useQueryClient();
  const auth = useAuth();
  const consent = useConsent();
  const abgleich = useEigeneBewertungenAbgleich();
  const name = g.komponenten?.[0] ?? g.bezeichnung;
  const eigene = useEigeneBewertung(g.schluessel, name);
  const [zustimmungFehlt, setZustimmungFehlt] = useState(false);
  const [benachrichtigungAus, setBenachrichtigungAus] = useState(false);
  const [loeschenFragen, setLoeschenFragen] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const stufe = eigene.bewertung?.stufe;
  const nichtVerfuegbar = auth.status === 'unavailable';

  /** Anmeldung verlangen, falls nötig, dann ausführen; Fehler sichtbar machen. */
  const mitKonto = async (aktion: () => Promise<void>) => {
    setFehler(null);
    if (auth.status !== 'signed-in') {
      try {
        await auth.signIn();
      } catch (error) {
        logError('mensa.bewerten.anmeldung', error);
        setFehler('bewertung.anmeldungFehler');
        return;
      }
    }
    try {
      await aktion();
    } catch (error) {
      const appError = logError('mensa.bewerten', error);
      setFehler(appError.kind === 'auth' ? 'bewertung.anmeldungFehler' : 'bewertung.speichernFehler');
    }
  };

  /** Erst bei der Höchstbewertung nach der Berechtigung fragen (SEC-F-080). */
  const richteBenachrichtigungEin = async () => {
    if (Platform.OS === 'web' || !(await leseBenachrichtigungEin())) return;
    if (!(await benachrichtigungErlaubt()) && !(await benachrichtigungBerechtigungAnfragen())) {
      setBenachrichtigungAus(true);
      return;
    }
    await lieblingsgerichtAbgleichRegistrieren();
    void fuehreLieblingsgerichtAbgleichAus().catch((error: unknown) => logError('mensa.abgleich', error));
  };

  const waehle = (neu: Stufe) => {
    if (!consent.personalDataAllowed) {
      setZustimmungFehlt(true);
      return;
    }
    void mitKonto(async () => {
      await eigene.bewerte(neu);
      if (neu === 3) await richteBenachrichtigungEin();
    });
  };

  const hinweis = (text: string) => <Text style={[styles.klein, { color: colors.textMuted }]}>{text}</Text>;
  const meldung = (text: string) => (
    <Text accessibilityLiveRegion="polite" style={[styles.klein, { color: colors.danger }]}>
      {text}
    </Text>
  );

  return (
    <View style={styles.block}>
      <Abschnittstitel>{t('bewertung.deine')}</Abschnittstitel>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('bewertung.deine')} style={styles.tasten}>
        {STUFEN.map((s) => {
          const gewaehlt = stufe === s;
          return (
            <Pressable
              key={s}
              accessibilityRole="radio"
              accessibilityLabel={t(`bewertung.stufe.${s}`)}
              accessibilityState={{ checked: gewaehlt, disabled: nichtVerfuegbar }}
              disabled={nichtVerfuegbar}
              onPress={() => waehle(s)}
              style={[
                styles.taste,
                { borderColor: gewaehlt ? colors.accent : colors.border },
                gewaehlt && { backgroundColor: colors.accent },
                nichtVerfuegbar && styles.gesperrt,
              ]}
            >
              <StufenSymbol stufe={s} size={24} color={gewaehlt ? colors.onAccent : colors.text} />
              <View style={styles.tasteZeile}>
                {gewaehlt ? <AppSymbol name="haken" size={14} color={colors.onAccent} /> : null}
                <Text style={[styles.tasteText, { color: gewaehlt ? colors.onAccent : colors.text }]}>
                  {t(`bewertung.stufe.${s}`)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {nichtVerfuegbar ? hinweis(t('bewertung.nichtVerfuegbar')) : null}
      {auth.status === 'signed-out' ? hinweis(t('bewertung.anmelden')) : null}
      {eigene.bewertung && !eigene.vonHeute ? hinweis(t('bewertung.frueher')) : null}
      {stufe === 3 ? hinweis(t('bewertung.lieblingsHinweis')) : null}
      {eigene.wartet ? hinweis(t('bewertung.wartet')) : eigene.laeuft ? hinweis(t('bewertung.laeuft')) : null}
      {fehler ? meldung(t(fehler)) : null}

      {eigene.fehlgeschlagen.map((e) => {
        const gewuenscht = (e.auftrag.nutzdaten as BewertungsAuftrag).stufe;
        return (
          <View key={e.mutationId} style={styles.block}>
            {meldung(t(fehlerSchluessel(e)))}
            <View style={styles.reihe}>
              {e.fehler?.code === 'bereits_bewertet' && gewuenscht ? (
                <AppButton
                  variant="secondary"
                  label={t('bewertung.aufStufeAendern', { stufe: t(`bewertung.stufe.${gewuenscht}`) })}
                  onPress={() => void mitKonto(() => eigene.aendereBestehende(e))}
                />
              ) : (
                <AppButton
                  variant="secondary"
                  label={t('common.retry')}
                  onPress={() => versucheErneut(client, e)}
                />
              )}
              <AppButton
                variant="destructive"
                label={t('warteschlange.verwerfen')}
                onPress={() => verwirf(client, e)}
              />
            </View>
          </View>
        );
      })}

      {abgleich.fehler ? (
        <>
          {meldung(t('bewertung.eigeneLadefehler'))}
          <AppButton variant="secondary" label={t('bewertung.eigeneNeuLaden')} onPress={abgleich.neuLaden} />
        </>
      ) : null}

      {eigene.bewertung ? (
        <AppButton variant="destructive" label={t('bewertung.loeschen')} onPress={() => setLoeschenFragen(true)} />
      ) : null}

      <ConfirmDialog
        visible={loeschenFragen}
        title={t('bewertung.loeschen')}
        message={t('bewertung.loeschenFrage')}
        actions={[
          {
            label: t('bewertung.loeschenBestaetigen'),
            variant: 'destructive',
            onPress: () => {
              setLoeschenFragen(false);
              void mitKonto(eigene.loesche);
            },
          },
          { label: t('common.cancel'), onPress: () => setLoeschenFragen(false) },
        ]}
        onDismiss={() => setLoeschenFragen(false)}
      />
      <ConfirmDialog
        visible={zustimmungFehlt}
        title={t('consent.requiredTitle')}
        message={t('consent.requiredBody')}
        actions={[
          {
            label: t('consent.reviewNow'),
            variant: 'primary',
            onPress: () => {
              setZustimmungFehlt(false);
              void consent.accept();
            },
          },
          { label: t('common.cancel'), onPress: () => setZustimmungFehlt(false) },
        ]}
        onDismiss={() => setZustimmungFehlt(false)}
      />
      <ConfirmDialog
        visible={benachrichtigungAus}
        title={t('mensa.benachrichtigungAusTitel')}
        message={t('mensa.benachrichtigungAusHinweis')}
        actions={[{ label: t('common.understood'), onPress: () => setBenachrichtigungAus(false) }]}
        onDismiss={() => setBenachrichtigungAus(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  inhalt: { gap: 20 },
  block: { gap: 8 },
  preise: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 10, marginVertical: 6 },
  preisSpalte: { flex: 1, gap: 2 },
  preis: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  preisGruppe: { fontSize: 13 },
  klein: { fontSize: 13 },
  reihe: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  tasten: { flexDirection: 'row', gap: 8 },
  taste: {
    flex: 1,
    minHeight: 72,
    minWidth: 44,
    borderWidth: 1,
    borderRadius: RADIUS.bedienelement,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: 8,
  },
  gesperrt: { opacity: 0.4 },
  tasteZeile: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  tasteText: { fontSize: 15, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
});
