import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { logError } from '@/errors/AppError';
import { useTheme } from '@/theme';
import { AppButton } from '@/ui/primitives';
import {
  kalenderZugriff,
  ladeZielkalender,
  letzteUebertragung,
  uebertrage,
  UnvollstaendigeUebertragung,
  type Uebertragung,
  type Zielkalender,
} from '../geraeteKalender';
import type { Exporttermin } from '../ics';
import { kalenderEreignisse } from '../kalenderEreignisse';
import { isoDatumVon } from '../wochenansicht';

// Requirements „Kalenderexport in Gerätekalender" und „Gleichrangiger
// Datei-Export und Verhalten bei verweigerter Berechtigung". Die Berechtigung
// wird erst mit „Kalender auswählen" angefragt; die Begründung steht darüber.

type Meldung = { text: string; fehler: boolean };

export function KalenderUebertragung({
  termine,
  gesperrt,
}: {
  /** Die Termine nach der aktuellen Auswahl. */
  termine: () => Exporttermin[];
  gesperrt: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [kalender, setKalender] = useState<Zielkalender[] | null>(null);
  const [zielId, setZielId] = useState<string | null>(null);
  const [verweigert, setVerweigert] = useState(false);
  const [vorherige, setVorherige] = useState<Uebertragung | null>(null);
  const [ersetzen, setErsetzen] = useState(true);
  const [laeuft, setLaeuft] = useState<'laden' | 'uebertragen' | null>(null);
  const [meldungen, setMeldungen] = useState<Meldung[]>([]);

  useEffect(() => {
    let aktiv = true;
    void letzteUebertragung().then((u) => {
      if (aktiv) setVorherige(u);
    });
    return () => {
      aktiv = false;
    };
  }, []);

  const ziel = kalender?.find((k) => k.id === zielId) ?? null;

  async function auswaehlen() {
    setMeldungen([]);
    setLaeuft('laden');
    try {
      const erlaubt = await kalenderZugriff();
      setVerweigert(!erlaubt);
      const liste = erlaubt ? await ladeZielkalender() : null;
      setKalender(liste);
      setZielId((id) => (liste?.some((k) => k.id === id) ? id : liste?.length === 1 ? liste[0]!.id : null));
    } catch {
      // Protokolliert in `geraeteKalender`.
      setMeldungen([{ text: t('schedule.export.kalender.listeFehler'), fehler: true }]);
    } finally {
      setLaeuft(null);
    }
  }

  async function oeffneEinstellungen() {
    try {
      await Linking.openSettings();
    } catch (error) {
      logError('schedule.kalender.einstellungen', error);
      setMeldungen([{ text: t('schedule.export.kalender.einstellungenFehler'), fehler: true }]);
    }
  }

  async function starten(nach: Zielkalender) {
    setMeldungen([]);
    setLaeuft('uebertragen');
    try {
      const aktuell = termine();
      const { nichtErsetzt } = await uebertrage(nach, kalenderEreignisse(aktuell), {
        ersetzen,
        jetzt: new Date(),
      });
      const neu: Meldung[] = [
        {
          text: t('schedule.export.kalender.fertig', { count: aktuell.length, kalender: nach.name }),
          fehler: false,
        },
      ];
      if (nichtErsetzt > 0) {
        neu.push({ text: t('schedule.export.kalender.nichtErsetzt', { count: nichtErsetzt }), fehler: false });
      }
      setMeldungen(neu);
      setVorherige(await letzteUebertragung());
    } catch (error) {
      // Protokolliert in `geraeteKalender`.
      const reste = error instanceof UnvollstaendigeUebertragung ? error.reste : 0;
      setMeldungen([
        {
          text:
            reste > 0
              ? t('schedule.export.kalender.reste', { count: reste })
              : t('schedule.export.kalender.fehler'),
          fehler: true,
        },
      ]);
    } finally {
      setLaeuft(null);
    }
  }

  return (
    <View style={styles.abschnitt}>
      <Text accessibilityRole="header" style={[styles.titel, { color: colors.text }]}>
        {t('schedule.export.kalender.titel')}
      </Text>
      <Text style={{ color: colors.textMuted }}>{t('schedule.export.kalender.warum')}</Text>

      {/* Oben im Abschnitt: Darunter wächst er nach der ersten Übertragung. */}
      {laeuft === 'uebertragen' ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>
          {t('schedule.export.kalender.laeuft')}
        </Text>
      ) : null}
      {meldungen.map(({ text, fehler }) => (
        <Text
          key={text}
          accessibilityLiveRegion={fehler ? 'assertive' : 'polite'}
          style={{ color: fehler ? colors.danger : colors.text }}
        >
          {text}
        </Text>
      ))}

      {kalender === null || kalender.length === 0 ? (
        <AppButton
          label={t('schedule.export.kalender.waehlen')}
          disabled={laeuft !== null}
          onPress={() => void auswaehlen()}
        />
      ) : null}
      {verweigert ? (
        <>
          <Text accessibilityLiveRegion="assertive" style={{ color: colors.text }}>
            {t('schedule.export.kalender.verweigert')}
          </Text>
          <AppButton
            label={t('schedule.export.kalender.einstellungen')}
            onPress={() => void oeffneEinstellungen()}
          />
        </>
      ) : null}
      {kalender?.length === 0 ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
          {t('schedule.export.kalender.keine')}
        </Text>
      ) : null}

      {kalender?.map((k) => {
        const gewaehlt = k.id === zielId;
        return (
          <Pressable
            key={k.id}
            accessibilityRole="radio"
            accessibilityState={{ selected: gewaehlt, disabled: laeuft !== null }}
            accessibilityLabel={k.konto && k.konto !== k.name ? `${k.name}, ${k.konto}` : k.name}
            disabled={laeuft !== null}
            onPress={() => setZielId(k.id)}
            style={styles.zeile}
          >
            <Text style={{ color: gewaehlt ? colors.accent : colors.textMuted, fontSize: 18 }}>
              {gewaehlt ? '●' : '○'}
            </Text>
            <View style={styles.name}>
              <Text style={{ color: colors.text, fontSize: 16 }}>{k.name}</Text>
              {k.konto && k.konto !== k.name ? (
                <Text style={{ color: colors.textMuted, fontSize: 13 }}>{k.konto}</Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}

      {vorherige && vorherige.ereignisse.length > 0 && kalender && kalender.length > 0 ? (
        <>
          <Text style={{ color: colors.text }}>
            {t('schedule.export.kalender.zuletzt', {
              datum: isoDatumVon(new Date(vorherige.am)).split('-').reverse().join('.'),
              kalender: vorherige.kalender,
            })}
          </Text>
          <View style={styles.zeile}>
            <Text style={{ color: colors.text, flex: 1 }}>{t('schedule.export.kalender.ersetzen')}</Text>
            <Switch
              accessibilityLabel={t('schedule.export.kalender.ersetzen')}
              value={ersetzen}
              disabled={laeuft !== null}
              onValueChange={setErsetzen}
            />
          </View>
          {ersetzen ? (
            <Text style={{ color: colors.textMuted }}>{t('schedule.export.kalender.ersetzenHinweis')}</Text>
          ) : null}
        </>
      ) : null}

      {ziel ? (
        <AppButton
          label={t('schedule.export.kalender.uebertragen', { kalender: ziel.name })}
          disabled={gesperrt || laeuft !== null}
          onPress={() => void starten(ziel)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  abschnitt: { gap: 12, marginTop: 8 },
  titel: { fontSize: 16, fontWeight: '600' },
  zeile: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12 },
  name: { flex: 1 },
});
