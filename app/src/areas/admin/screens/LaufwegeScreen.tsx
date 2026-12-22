import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppError } from '@/errors/AppError';
import { useTheme } from '@/theme';
import { AppButton } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { AsyncStates } from '@/ui/state/AsyncStates';
import { AdminGate } from '../ui/AdminGate';
import { Meldung } from '../ui/Meldung';
import { useEntfernenRueckfrage } from '../ui/useEntfernenRueckfrage';
import { useAdminApi, type Laufweg } from '../api';
import { parseDezimal, zahlText } from '../zahl';

// ADMIN-F-090 / ADMIN-F-100: Laufwege zwischen Raumkennungen pflegen. Eine
// Raumkennung, die nicht in den Raumdaten vorkommt, wird nach dem Speichern
// benannt, aber nicht abgelehnt.

export function LaufwegeScreen() {
  const { t } = useTranslation();
  const { laufwege, laufwegeSpeichern } = useAdminApi();

  return (
    <AdminGate>
      <Screen scroll>
        <AsyncStates
          query={laufwege}
          isEmpty={() => false}
          emptyNextStep={t('admin.laufwege.emptyNextStep')}
        >
          {({ wege, etag }) => <Editor initial={wege} etag={etag} speichern={laufwegeSpeichern} />}
        </AsyncStates>
      </Screen>
    </AdminGate>
  );
}

/** Laufweg im Editor: das Gewicht als eingegebener Text. */
type Zeile = Omit<Laufweg, 'gewicht'> & { gewicht: string };

function leererWeg(): Zeile {
  return { vonRoomId: '', nachRoomId: '', gewicht: '1' };
}

function Editor({
  initial,
  etag,
  speichern,
}: {
  initial: Laufweg[];
  etag: string;
  speichern: ReturnType<typeof useAdminApi>['laufwegeSpeichern'];
}) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const alsZeilen = (wege: Laufweg[]): Zeile[] =>
    wege.map((w) => ({ ...w, gewicht: zahlText(w.gewicht, i18n.language) }));
  const [zeilen, setZeilen] = useState<Zeile[]>(() => alsZeilen(initial));
  const [unbekannt, setUnbekannt] = useState<string[]>([]);
  const [meldung, setMeldung] = useState<{ schluessel: string; fehler: boolean; zeile?: number } | null>(null);
  const { frage, dialog } = useEntfernenRueckfrage();

  useEffect(() => {
    setZeilen(alsZeilen(initial));
    // Nur ein neuer Serverstand ersetzt die Eingaben, ein Sprachwechsel nicht.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  /** Jede Änderung macht die Rückmeldung zum letzten Speichern gegenstandslos. */
  const aendern = (wie: (prev: Zeile[]) => Zeile[]) => {
    setMeldung(null);
    setZeilen(wie);
  };
  const setZeile = (i: number, patch: Partial<Zeile>) =>
    aendern((prev) => prev.map((z, k) => (k === i ? { ...z, ...patch } : z)));

  async function absenden() {
    // Eine halb ausgefüllte Zeile fiele sonst beim Speichern stillschweigend weg.
    if (zeilen.some((z) => !z.vonRoomId !== !z.nachRoomId)) {
      setMeldung({ schluessel: 'admin.laufwege.unvollstaendig', fehler: true });
      return;
    }
    const wege: Laufweg[] = [];
    for (const [i, z] of zeilen.entries()) {
      if (!z.vonRoomId || !z.nachRoomId) continue;
      const gewicht = parseDezimal(z.gewicht);
      if (gewicht === null) {
        setMeldung({ schluessel: 'admin.laufwege.gewichtUngueltig', fehler: true, zeile: i + 1 });
        return;
      }
      wege.push({ ...z, gewicht });
    }
    setMeldung(null);
    try {
      const ergebnis = await speichern.mutateAsync({ wege, etag });
      setUnbekannt(ergebnis.unbekannteRaeume);
      // Bei unbekannten Kennungen sagt deren Hinweis schon „Gespeichert".
      if (ergebnis.unbekannteRaeume.length === 0) setMeldung({ schluessel: 'admin.saved', fehler: false });
    } catch (error) {
      const err = AppError.from(error);
      setMeldung({
        schluessel:
          err.code === 'laufweg_selbstbezug'
            ? 'admin.laufwege.selfRef'
            : err.status === 412
              ? 'admin.staleReloaded'
              : 'admin.saveError',
        fehler: true,
      });
    }
  }

  return (
    <View style={styles.wrap}>
      {zeilen.map((z, i) => (
        <View key={i} style={[styles.zeile, { borderColor: colors.border }]}>
          <Feld
            label={t('admin.laufwege.from')}
            value={z.vonRoomId}
            onChange={(v) => setZeile(i, { vonRoomId: v })}
          />
          <Feld
            label={t('admin.laufwege.to')}
            value={z.nachRoomId}
            onChange={(v) => setZeile(i, { nachRoomId: v })}
          />
          <Feld
            label={t('admin.laufwege.weight')}
            value={z.gewicht}
            keyboard="decimal-pad"
            onChange={(v) => setZeile(i, { gewicht: v })}
          />
          <AppButton
            label={t('admin.remove')}
            variant="destructive"
            onPress={() =>
              frage(z.vonRoomId || z.nachRoomId ? `${z.vonRoomId} → ${z.nachRoomId}` : '', () =>
                aendern((prev) => prev.filter((_, k) => k !== i)),
              )
            }
          />
        </View>
      ))}

      <AppButton
        label={t('admin.laufwege.add')}
        variant="secondary"
        onPress={() => aendern((prev) => [...prev, leererWeg()])}
      />

      {unbekannt.length > 0 ? (
        <Text style={[styles.warn, { color: colors.danger }]}>
          {t('admin.laufwege.unknownRooms', { rooms: unbekannt.join(', ') })}
        </Text>
      ) : null}

      {meldung ? <Meldung text={t(meldung.schluessel, { zeile: meldung.zeile })} fehler={meldung.fehler} /> : null}
      <AppButton label={t('admin.save')} onPress={absenden} disabled={speichern.isPending} />
      {dialog}
    </View>
  );
}

function Feld({
  label,
  value,
  onChange,
  keyboard,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  keyboard?: 'decimal-pad';
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.feld}>
      <Text style={[styles.feldLabel, { color: colors.textMuted }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        autoCapitalize="characters"
        keyboardType={keyboard ?? 'default'}
        accessibilityLabel={label}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  zeile: { borderWidth: 1, borderRadius: 10, padding: 12, gap: 8 },
  feld: { gap: 4 },
  feldLabel: { fontSize: 13 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12 },
  warn: { fontSize: 14 },
});
