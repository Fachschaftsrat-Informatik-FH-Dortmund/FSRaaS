import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { AppError } from '@/errors/AppError';
import { useTheme } from '@/theme';
import { AppSymbol } from '@/ui/AppSymbol';
import { AppButton, MessageView } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { Spalte } from '../ui/Spalte';

// Einstieg in die Verwaltung (SHELL-F-060). Der Bereich ist nur mit
// Verwaltungsrolle nutzbar (ADMIN-F-020); die serverseitige Ablehnung ist die
// eigentliche Schutzmaßnahme (ADMIN-F-010). Derselbe Funktionsumfang steht in
// der App und im Web-Export (ADMIN-F-030) — dieselbe Codebasis.

const SEKTIONEN = [
  { key: 'meldungen', href: '/more/admin/meldungen', rolle: 'fsr-redaktion' as const },
  { key: 'rollen', href: '/more/admin/rollen', rolle: 'fsr-redaktion' as const },
  { key: 'stammdaten', href: '/more/admin/stammdaten', rolle: 'fsr-redaktion' as const },
  { key: 'laufwege', href: '/more/admin/laufwege', rolle: 'fsr-redaktion' as const },
];

export function AdminScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { status, roles, displayName, signIn, signOut } = useAuth();
  const [fehler, setFehler] = useState<string | null>(null);
  const [beschaeftigt, setBeschaeftigt] = useState(false);

  if (status === 'unavailable') {
    return (
      <Screen>
        <MessageView
          symbol="gesperrt"
          title={t('admin.authNotConfigured')}
          body={t('admin.authNotConfiguredBody')}
        />
      </Screen>
    );
  }

  if (status === 'loading') {
    return (
      <Screen>
        <MessageView busy title={t('states.loading')} />
      </Screen>
    );
  }

  if (status === 'signed-out') {
    return (
      <Screen>
        <MessageView
          symbol="schluessel"
          title={t('admin.signInPrompt')}
          body={t('admin.signInBody')}
          action={
            <AppButton
              label={t('admin.signIn')}
              onPress={async () => {
                setFehler(null);
                setBeschaeftigt(true);
                try {
                  await signIn();
                } catch (error) {
                  setFehler(AppError.from(error).message);
                } finally {
                  setBeschaeftigt(false);
                }
              }}
              disabled={beschaeftigt}
            />
          }
        />
        {fehler ? <Text style={[styles.fehler, { color: colors.danger }]}>{t(fehler)}</Text> : null}
      </Screen>
    );
  }

  // Angemeldet.
  if (roles.length === 0) {
    return (
      <Screen>
        <MessageView
          symbol="keinZugang"
          title={t('admin.noRole')}
          body={t('admin.noRoleBody')}
          action={<AppButton label={t('admin.signOut')} variant="secondary" onPress={() => void signOut()} />}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Spalte>
        <Text style={[styles.begruessung, { color: colors.textMuted }]}>
          {t('admin.signedInAs', { name: displayName ?? '—' })}
        </Text>
        <View>
          {SEKTIONEN.map((s) => (
            <View key={s.key} style={[styles.linie, { borderBottomColor: colors.border }]}>
              <Link href={s.href} asChild>
                <Pressable accessibilityRole="link" style={styles.zeile}>
                  <Text style={[styles.zeileText, { color: colors.text }]}>{t(`admin.sections.${s.key}`)}</Text>
                  <AppSymbol name="weiter" size={18} color={colors.textMuted} />
                </Pressable>
              </Link>
            </View>
          ))}
        </View>
        <View style={styles.abmelden}>
          <AppButton label={t('admin.signOut')} variant="secondary" onPress={() => void signOut()} />
        </View>
      </Spalte>
    </Screen>
  );
}

const styles = StyleSheet.create({
  begruessung: { fontSize: 14 },
  linie: { borderBottomWidth: 1 },
  zeile: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 12 },
  zeileText: { flex: 1, fontSize: 18 },
  abmelden: { marginTop: 8, alignItems: 'flex-start' },
  fehler: { fontSize: 14, paddingHorizontal: 24, marginTop: 12 },
});
