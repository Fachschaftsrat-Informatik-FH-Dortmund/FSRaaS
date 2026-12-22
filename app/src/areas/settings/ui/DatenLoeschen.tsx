import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { reloadAppAsync } from 'expo';

import { useAuth } from '@/auth/AuthProvider';
import { logError } from '@/errors/AppError';
import { ConfirmDialog, type ConfirmDialogAction } from '@/ui/ConfirmDialog';
import { AppButton } from '@/ui/primitives';
import { loescheLokaleDaten, type Loeschbereich } from '../lokaleDatenLoeschen';

type Schritt =
  | { art: 'aus' }
  | { art: 'frage' }
  | { art: 'laeuft' }
  | { art: 'fertig' }
  | { art: 'teilweise'; bereiche: Loeschbereich[] };

function neustarten(): void {
  reloadAppAsync('Alle lokalen Daten gelöscht').catch((error) => logError('datenLoeschen.neustart', error));
}

/** Bedienweg zu „Alle lokalen Daten löschen": Rückfrage, Ablauf, Ergebnis. */
export function DatenLoeschen() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { status, signOut } = useAuth();
  const [schritt, setSchritt] = useState<Schritt>({ art: 'aus' });

  const loeschen = async () => {
    const warAngemeldet = status === 'signed-in';
    setSchritt({ art: 'laeuft' });
    const bereiche = await loescheLokaleDaten(client);
    // Die vorhandene Abmeldung beendet zusätzlich die Sitzung beim
    // Identitätsanbieter. Sie steht am Ende, weil sie den Browser öffnet.
    if (warAngemeldet) {
      try {
        await signOut();
      } catch (error) {
        logError('datenLoeschen.abmeldung', error);
        if (!bereiche.includes('anmeldung')) bereiche.push('anmeldung');
      }
    }
    if (bereiche.length > 0) {
      setSchritt({ art: 'teilweise', bereiche });
      return;
    }
    // Bleibt der Neustart aus (Android ohne Activity), sagt der Dialog, was zu tun ist.
    setSchritt({ art: 'fertig' });
    neustarten();
  };

  const starten = () => {
    loeschen().catch((error) => {
      logError('datenLoeschen', error);
      setSchritt({ art: 'teilweise', bereiche: ['appDaten'] });
    });
  };

  let meldung = '';
  let aktionen: ConfirmDialogAction[] = [];
  switch (schritt.art) {
    case 'frage':
      meldung = t('datenLoeschen.frage');
      aktionen = [
        { label: t('datenLoeschen.bestaetigen'), variant: 'destructive', onPress: starten },
        { label: t('common.cancel'), onPress: () => setSchritt({ art: 'aus' }) },
      ];
      break;
    case 'laeuft':
      meldung = t('datenLoeschen.laeuft');
      break;
    case 'fertig':
      meldung = t('datenLoeschen.fertig');
      aktionen = [{ label: t('datenLoeschen.neustart'), onPress: neustarten }];
      break;
    case 'teilweise':
      meldung = t('datenLoeschen.teilweise', {
        bereiche: schritt.bereiche.map((b) => `• ${t(`datenLoeschen.bereich.${b}`)}`).join('\n'),
      });
      aktionen = [
        { label: t('common.retry'), variant: 'destructive', onPress: starten },
        { label: t('datenLoeschen.neustart'), onPress: neustarten },
      ];
      break;
  }

  return (
    <>
      <AppButton
        label={t('datenLoeschen.aktion')}
        variant="destructive"
        onPress={() => setSchritt({ art: 'frage' })}
      />
      <ConfirmDialog
        visible={schritt.art !== 'aus'}
        title={t('datenLoeschen.aktion')}
        message={meldung}
        actions={aktionen}
        // Zurück-Taste bricht nur die Rückfrage ab, nie einen laufenden Vorgang.
        onDismiss={() => setSchritt((s) => (s.art === 'frage' ? { art: 'aus' } : s))}
      />
    </>
  );
}
