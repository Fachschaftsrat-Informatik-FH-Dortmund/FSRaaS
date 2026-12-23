import { useState } from 'react';
import { Platform } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/auth/AuthProvider';
import { AppError, logError } from '@/errors/AppError';
import { ConfirmDialog, type ConfirmDialogAction } from '@/ui/ConfirmDialog';
import { AppButton } from '@/ui/primitives';
import { loescheKonto, type Loeschergebnis } from '../kontoLoeschen';

type Schritt = { art: 'aus' } | { art: 'frage' } | { art: 'laeuft' } | Loeschergebnis;

/** Einstiegspunkt zur Kontolöschung; nur in der App, nicht im Web-Export der Verwaltung. */
export function KontoLoeschen() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const auth = useAuth();
  const [schritt, setSchritt] = useState<Schritt>({ art: 'aus' });

  if (Platform.OS === 'web') return null;

  const schliessen = () => setSchritt({ art: 'aus' });
  const starten = () => {
    setSchritt({ art: 'laeuft' });
    loescheKonto(client, auth)
      .then((ergebnis) => setSchritt(ergebnis.art === 'abgebrochen' ? { art: 'aus' } : ergebnis))
      .catch((error: unknown) => {
        logError('kontoLoeschen', error);
        setSchritt({ art: 'fehler', grund: AppError.from(error).message });
      });
  };
  const loeschen = (label: string): ConfirmDialogAction => ({ label, variant: 'destructive', onPress: starten });

  let meldung = '';
  let aktionen: ConfirmDialogAction[] = [];
  switch (schritt.art) {
    case 'frage':
      meldung = t('kontoLoeschen.frage');
      if (auth.roles.length > 0) meldung += `\n\n${t('kontoLoeschen.frageVerwaltung')}`;
      aktionen = [loeschen(t('kontoLoeschen.weiter')), { label: t('common.cancel'), onPress: schliessen }];
      break;
    case 'laeuft':
      meldung = t('kontoLoeschen.laeuft');
      break;
    case 'geloescht':
    case 'anderesKonto':
      meldung = t(`kontoLoeschen.${schritt.art}`);
      aktionen = [{ label: t('common.done'), onPress: schliessen }];
      break;
    case 'fehler':
      meldung = t('kontoLoeschen.fehler', { grund: t(schritt.grund) });
      aktionen = [loeschen(t('common.retry')), { label: t('common.done'), onPress: schliessen }];
      break;
    case 'besteht':
      meldung = t('kontoLoeschen.besteht');
      aktionen = [loeschen(t('kontoLoeschen.erneut')), { label: t('common.done'), onPress: schliessen }];
      break;
    case 'unklar':
      meldung = t('kontoLoeschen.unklar');
      aktionen = [{ label: t('common.done'), onPress: schliessen }];
      break;
  }

  return (
    <>
      {auth.status === 'signed-in' ? (
        <AppButton label={t('kontoLoeschen.aktion')} variant="destructive" onPress={() => setSchritt({ art: 'frage' })} />
      ) : null}
      {/* Bleibt nach der Abmeldung stehen, damit das Ergebnis lesbar ist. */}
      <ConfirmDialog
        visible={schritt.art !== 'aus'}
        title={t('kontoLoeschen.aktion')}
        message={meldung}
        actions={aktionen}
        // Zurück-Taste schließt Rückfrage und Ergebnis, nie einen laufenden Vorgang.
        onDismiss={() => setSchritt((s) => (s.art === 'laeuft' ? s : { art: 'aus' }))}
      />
    </>
  );
}
