import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppError } from '@/errors/AppError';
import { useTheme } from '@/theme';
import { Eingabefeld, Kaestchen } from '@/ui/Bedienelemente';
import { AppButton } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { AsyncStates } from '@/ui/state/AsyncStates';
import { AdminGate } from '../ui/AdminGate';
import { Meldung } from '../ui/Meldung';
import { Spalte } from '../ui/Spalte';
import { useAdminApi, type Rollenzuweisung } from '../api';

type Rolle = 'fsr-redaktion' | 'moderation';

// ADMIN-F-070: Zuweisen und Entziehen der Rollen FSR-Redaktion und Moderation.
// Führendes System ist Authentik (INT-012); ist dessen Verwaltungs-API nicht
// erreichbar, meldet das Backend 503 — hier als eigener Hinweis, nicht als
// allgemeiner Fehler (ADMIN Abschnitt 9).

export function RollenScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { rollen, rollenSpeichern } = useAdminApi();
  const [neuKonto, setNeuKonto] = useState('');
  const [fehler, setFehler] = useState<{ kontoId: string; schluessel: string } | null>(null);

  if (rollen.isError) {
    const err = AppError.from(rollen.error);
    if (err.code === 'authentik_nicht_verfuegbar') {
      return (
        <AdminGate>
          <Screen>
            <Text style={[styles.hinweis, { color: colors.textMuted }]}>{t('admin.roles.unavailable')}</Text>
          </Screen>
        </AdminGate>
      );
    }
  }

  async function speichern(kontoId: string, rollenNeu: Rolle[]) {
    setFehler(null);
    try {
      await rollenSpeichern.mutateAsync({ kontoId, rollen: rollenNeu });
    } catch (error) {
      const err = AppError.from(error);
      const schluessel =
        err.code === 'letzte_redaktion'
          ? 'admin.roles.lastRedaktion'
          : err.code === 'konto_unbekannt'
            ? 'admin.roles.unknownAccount'
            : err.code === 'authentik_nicht_verfuegbar'
              ? 'admin.roles.unavailable'
              : 'admin.saveError';
      setFehler({ kontoId, schluessel });
    }
  }

  return (
    <AdminGate>
      <Screen scroll>
        <Spalte>
        <AsyncStates
          query={rollen}
          isEmpty={(list) => list.length === 0}
          emptyNextStep={t('admin.roles.emptyNextStep')}
        >
          {(list) => (
            <View style={styles.list}>
              {list.map((z) => (
                <Zeile
                  key={z.kontoId}
                  zuweisung={z}
                  onSpeichern={speichern}
                  fehler={fehler?.kontoId === z.kontoId ? fehler.schluessel : null}
                />
              ))}
              <View style={styles.addBox}>
                <Text style={[styles.addLabel, { color: colors.text }]}>{t('admin.roles.addLabel')}</Text>
                <Text style={[styles.addHint, { color: colors.textMuted }]}>{t('admin.roles.addHint')}</Text>
                <Eingabefeld
                  value={neuKonto}
                  onChangeText={setNeuKonto}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder={t('admin.roles.addPlaceholder')}
                  accessibilityLabel={t('admin.roles.addLabel')}
                />
                <AppButton
                  label={t('admin.roles.addRedaktion')}
                  onPress={() => {
                    const kennung = neuKonto.trim();
                    if (kennung) void speichern(kennung, ['fsr-redaktion']);
                    setNeuKonto('');
                  }}
                  disabled={!neuKonto.trim() || rollenSpeichern.isPending}
                />
                {fehler && !list.some((z) => z.kontoId === fehler.kontoId) ? (
                  <Meldung text={t(fehler.schluessel)} fehler />
                ) : null}
              </View>
            </View>
          )}
        </AsyncStates>
        </Spalte>
      </Screen>
    </AdminGate>
  );
}

function Zeile({
  zuweisung,
  onSpeichern,
  fehler,
}: {
  zuweisung: Rollenzuweisung;
  onSpeichern: (kontoId: string, rollen: Rolle[]) => void;
  /** i18n-Schlüssel der Ablehnung zu diesem Konto. */
  fehler: string | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const serverRollen = (zuweisung.rollen as Rolle[]).slice().sort().join(',');
  const [rollenState, setRollenState] = useState<Rolle[]>(zuweisung.rollen as Rolle[]);

  // Nach jedem Nachladen (Erfolg wie abgelehnter Speicherversuch) den lokalen
  // Zustand auf den tatsächlichen Serverstand zurückführen (ADMIN-F-080).
  useEffect(() => {
    setRollenState(serverRollen ? (serverRollen.split(',') as Rolle[]) : []);
  }, [serverRollen]);

  const toggle = (r: Rolle) =>
    setRollenState((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));

  const geaendert = [...rollenState].sort().join(',') !== serverRollen;

  return (
    <View style={[styles.zeile, { borderBottomColor: colors.border }]}>
      <Text style={[styles.name, { color: colors.text }]}>
        {zuweisung.anzeigename ?? zuweisung.kontoId}
      </Text>
      <View style={styles.toggles}>
        {(['fsr-redaktion', 'moderation'] as Rolle[]).map((r) => {
          const an = rollenState.includes(r);
          const label = t(`admin.roles.${r === 'fsr-redaktion' ? 'redaktion' : 'moderation'}`);
          return (
            <Pressable
              key={r}
              accessibilityRole="checkbox"
              accessibilityLabel={label}
              accessibilityState={{ checked: an }}
              onPress={() => toggle(r)}
              style={styles.wahl}
            >
              <Kaestchen an={an} />
              <Text style={[styles.wahlText, { color: colors.text }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {geaendert ? (
        <AppButton
          label={t('admin.roles.save')}
          onPress={() => onSpeichern(zuweisung.kontoId, rollenState)}
        />
      ) : null}
      {fehler ? <Meldung text={t(fehler)} fehler /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  zeile: { paddingVertical: 12, borderBottomWidth: 1, gap: 8 },
  name: { fontSize: 16, fontWeight: '600' },
  toggles: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24 },
  wahl: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  wahlText: { fontSize: 16 },
  hinweis: { fontSize: 15 },
  addBox: { marginTop: 24, gap: 8 },
  addLabel: { fontSize: 15, fontWeight: '600' },
  addHint: { fontSize: 13 },
});
