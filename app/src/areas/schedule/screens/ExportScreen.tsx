import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import DateTimePicker from '@react-native-community/datetimepicker';

import { logError } from '@/errors/AppError';
import { useTheme } from '@/theme';
import { AppButton, MessageView } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { useVorlesungszeit } from '../api';
import { teileStundenplan } from '../exportDatei';
import { erzeugeIcs, sammleTermine, type IcsEingabe, type IcsTexte, type Terminarten } from '../ics';
import { useModulnamen } from '../modulnamen';
import { useScheduleEntries } from '../planStore';
import { KalenderUebertragung } from '../ui/KalenderUebertragung';
import { isoDatumVon } from '../wochenansicht';

// Bildschirm „Stundenplan exportieren" (Requirements „iCal-Export", „Auswahl
// der Terminarten beim Export", „Vorbelegter Exportzeitraum", „Gleichrangiger
// Datei-Export und Verhalten bei verweigerter Berechtigung"). Auswahl und
// Zeitraum gelten für beide Wege; alles entsteht auf dem Gerät.

const ARTEN = ['offiziell', 'eigen', 'pruefung'] as const;

/** `YYYY-MM-DD` als `TT.MM.JJJJ`. */
function datumText(iso: string): string {
  return iso.split('-').reverse().join('.');
}

/** `YYYY-MM-DD` als `Date` zur Mittagszeit — Startwert der Datumsauswahl. */
function alsDate(iso: string): Date {
  const [j, m, t] = iso.split('-').map(Number);
  return new Date(j!, m! - 1, t!, 12);
}

export function ExportScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { entries, loaded } = useScheduleEntries();
  const { namen, loaded: namenGeladen } = useModulnamen();
  const semester = useVorlesungszeit();

  const [arten, setArten] = useState<Terminarten>({ offiziell: true, eigen: true, pruefung: true });
  // Eingabe und Vorbelegung getrennt: Die Eingabe hat Vorrang, auch wenn die
  // Semesterdaten erst danach eintreffen.
  const [eingabe, setEingabe] = useState<{ von?: string; bis?: string }>({});
  const [offen, setOffen] = useState<'von' | 'bis' | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehlgeschlagen, setFehlgeschlagen] = useState(false);

  useEffect(() => {
    if (semester.error) logError('schedule.export.semester', semester.error);
  }, [semester.error]);

  if (!loaded || !namenGeladen) {
    return (
      <Screen center>
        <MessageView busy title={t('states.loading')} />
      </Screen>
    );
  }

  const vorbelegung = (sekunden: number | null | undefined) =>
    sekunden == null ? undefined : isoDatumVon(new Date(sekunden * 1000));
  const von = eingabe.von ?? vorbelegung(semester.data?.von);
  const bis = eingabe.bis ?? vorbelegung(semester.data?.bis);

  const texte: IcsTexte = {
    veranstaltung: (name, art) => t('schedule.export.veranstaltung', { name, art }),
    pruefung: (name) => t('schedule.export.pruefung', { name }),
    lehrperson: (name) => t('schedule.export.lehrperson', { name }),
    bezeichnung: (name) => t('schedule.export.bezeichnung', { name }),
    quelle: t('schedule.pruefungen.quelle'),
  };
  const auswahl = (): IcsEingabe | null =>
    von && bis && von <= bis ? { entries, von, bis, arten, jetzt: new Date(), namen, texte } : null;
  const termine = () => {
    const eingang = auswahl();
    return eingang ? sammleTermine(eingang) : [];
  };
  const anzahl = termine().length;
  const sperrgrund = !ARTEN.some((a) => arten[a])
    ? 'schedule.export.nichtsGewaehlt'
    : !von || !bis
      ? 'schedule.export.zeitraumFehlt'
      : bis < von
        ? 'schedule.export.bisVorVon'
        : anzahl === 0
          ? 'schedule.export.keineTermine'
          : null;

  async function exportieren() {
    const eingang = auswahl();
    if (!eingang) return;
    setFehlgeschlagen(false);
    setLaeuft(true);
    try {
      await teileStundenplan(erzeugeIcs(eingang).text, t('schedule.export.titel'));
    } catch {
      // Protokolliert in `teileStundenplan`.
      setFehlgeschlagen(true);
    } finally {
      setLaeuft(false);
    }
  }

  return (
    <Screen scroll tight>
      {ARTEN.map((art) => (
        <View key={art} style={styles.schalterZeile}>
          <Text style={{ color: colors.text, flex: 1 }}>{t(`schedule.export.art.${art}`)}</Text>
          <Switch
            accessibilityLabel={t(`schedule.export.art.${art}`)}
            value={arten[art]}
            onValueChange={(wert) => setArten((a) => ({ ...a, [art]: wert }))}
          />
        </View>
      ))}

      {(['von', 'bis'] as const).map((feld) => {
        const wert = feld === 'von' ? von : bis;
        const label = t(`schedule.export.${feld}`);
        return (
          <View key={feld} style={styles.feld}>
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>{label}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => setOffen(feld)}
              style={[styles.eingabe, { borderColor: colors.border }]}
            >
              <Text style={{ color: wert ? colors.text : colors.textMuted, fontSize: 16 }}>
                {wert ? datumText(wert) : t('schedule.export.datumWaehlen')}
              </Text>
            </Pressable>
            {offen === feld ? (
              <DateTimePicker
                testID={`${feld}-picker`}
                value={wert ? alsDate(wert) : new Date()}
                mode="date"
                onChange={(_event, gewaehlt) => {
                  setOffen(null);
                  if (gewaehlt) setEingabe((e) => ({ ...e, [feld]: isoDatumVon(gewaehlt) }));
                }}
              />
            ) : null}
          </View>
        );
      })}

      {(!von || !bis) && semester.fetchStatus !== 'fetching' ? (
        <Text style={{ color: colors.textMuted }}>{t('schedule.export.semesterFehlt')}</Text>
      ) : null}

      {sperrgrund ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
          {t(sperrgrund)}
        </Text>
      ) : (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
          {t('schedule.export.anzahl', { count: anzahl })}
        </Text>
      )}
      <Text style={{ color: colors.textMuted }}>{t('schedule.export.hinweis')}</Text>

      {Platform.OS === 'web' ? null : (
        <KalenderUebertragung termine={termine} gesperrt={sperrgrund !== null} />
      )}

      <Text accessibilityRole="header" style={[styles.titel, { color: colors.text }]}>
        {t('schedule.export.dateiTitel')}
      </Text>
      {fehlgeschlagen ? (
        <Text accessibilityLiveRegion="assertive" style={{ color: colors.danger }}>
          {t('schedule.export.fehler')}
        </Text>
      ) : null}

      <AppButton
        label={t('schedule.export.ausfuehren')}
        disabled={sperrgrund !== null || laeuft}
        onPress={() => void exportieren()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  schalterZeile: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12 },
  feld: { gap: 4 },
  titel: { fontSize: 16, fontWeight: '600', marginTop: 8 },
  eingabe: { minHeight: 44, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, justifyContent: 'center' },
});
