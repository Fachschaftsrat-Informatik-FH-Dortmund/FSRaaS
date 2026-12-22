import { useState, type ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppError } from '@/errors/AppError';
import { useTheme } from '@/theme';
import { AppButton, MessageView } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { useAuth } from './AuthProvider';

// Sperre vor den Stundenplan- und Raumdaten, die nur FB4-Angehörige sehen
// (ADR 0022). Der Inhalt wird erst mit Berechtigung eingehängt — vorher läuft
// kein geschützter Abruf. Die Rolle aus dem Token steuert nur die Anzeige;
// maßgeblich bleibt das Backend.

export function NurFuerBerechtigte({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { status, istFb4Angehoerig, signIn, signOut } = useAuth();
  const [fehler, setFehler] = useState<string | null>(null);
  const [beschaeftigt, setBeschaeftigt] = useState(false);

  if (status === 'signed-in' && istFb4Angehoerig) return <>{children}</>;

  if (status === 'loading') {
    return (
      <Screen center>
        <MessageView busy title={t('states.loading')} />
      </Screen>
    );
  }

  if (status === 'unavailable') {
    return (
      <Screen center>
        <MessageView symbol="🔒" title={t('admin.authNotConfigured')} body={t('zugang.nichtEingerichtet')} />
      </Screen>
    );
  }

  if (status === 'signed-in') {
    return (
      <Screen center>
        <MessageView
          symbol="⛔"
          title={t('admin.noRole')}
          body={t('zugang.nichtBerechtigt')}
          action={<AppButton label={t('admin.signOut')} variant="secondary" onPress={() => void signOut()} />}
        />
      </Screen>
    );
  }

  const anmelden = async () => {
    setFehler(null);
    setBeschaeftigt(true);
    try {
      await signIn();
    } catch (error) {
      setFehler(AppError.from(error).message);
    } finally {
      setBeschaeftigt(false);
    }
  };

  return (
    <Screen center>
      <MessageView
        symbol="🔑"
        title={t('admin.signInPrompt')}
        body={t('zugang.anmelden')}
        action={<AppButton label={t('admin.signIn')} onPress={() => void anmelden()} disabled={beschaeftigt} />}
      />
      {fehler ? <Text style={[styles.fehler, { color: colors.danger }]}>{t(fehler)}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fehler: { fontSize: 14, textAlign: 'center', marginTop: 12 },
});
