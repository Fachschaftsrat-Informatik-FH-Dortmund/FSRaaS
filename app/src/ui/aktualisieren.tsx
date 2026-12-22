import { useState } from 'react';
import { RefreshControl } from 'react-native';
import { onlineManager } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { AppButton } from './primitives';

/**
 * Requirement „Manuelle Aktualisierungsgeste für abrufbare entfernte Daten":
 * Ziehen zum Aktualisieren und daneben die sichtbare Aktion (Requirement „Zweiter
 * sichtbarer Bedienweg statt reiner Geste" — im Web gibt es die Geste nicht).
 * Der Anzeiger hängt allein an der Geste, nicht am Abrufzustand der Abfragen.
 */
export function useAktualisieren(laden: () => unknown) {
  const { t } = useTranslation();
  const [zieht, setZieht] = useState(false);

  function ziehen() {
    const lauf = laden();
    // Ohne Netz pausiert der Abruf und endet nie — dann kein Anzeiger.
    if (!onlineManager.isOnline()) return;
    setZieht(true);
    void Promise.resolve(lauf).finally(() => setZieht(false));
  }

  return {
    refreshControl: <RefreshControl refreshing={zieht} onRefresh={ziehen} />,
    knopf: <AppButton variant="secondary" label={t('common.refresh')} onPress={() => void laden()} />,
  };
}
