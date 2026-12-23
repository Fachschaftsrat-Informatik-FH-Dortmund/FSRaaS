import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { ErrorBoundaryProps } from 'expo-router';

import { ThemeProvider } from '@/theme';
import { AppButton, MessageView } from '@/ui/primitives';
import { Screen } from '@/ui/Screen';
import { logError } from './AppError';

// Requirement „Auffangansicht bei einem Fehler in einer Ansicht" (Capability
// `app-shell`): Ohne sie bliebe der Bildschirm leer, sobald eine Ansicht beim
// Zeichnen scheitert.

function Inhalt({ error, retry, ohneKopfzeile }: ErrorBoundaryProps & { ohneKopfzeile?: boolean }) {
  const { t } = useTranslation();
  useEffect(() => {
    logError('ansicht.zeichnen', error);
  }, [error]);
  return (
    <Screen ohneKopfzeile={ohneKopfzeile}>
      <MessageView
        symbol="warnung"
        title={t('ansichtsfehler.titel')}
        body={t(ohneKopfzeile ? 'ansichtsfehler.textApp' : 'ansichtsfehler.text')}
        action={<AppButton label={t('common.retry')} onPress={() => void retry()} />}
      />
    </Screen>
  );
}

/** Ersetzt nur die gescheiterte Ansicht; Kopfzeile und Tab-Leiste bleiben bedienbar. */
export function Fehleransicht(props: ErrorBoundaryProps) {
  return <Inhalt {...props} />;
}

/** Für Fehler außerhalb einer Ansicht: Dort fehlt der Anbieter-Baum der App. */
export function AppFehleransicht(props: ErrorBoundaryProps) {
  return (
    <ThemeProvider>
      <Inhalt {...props} ohneKopfzeile />
    </ThemeProvider>
  );
}
