// Requirements „Alle lokalen Daten löschen" (Capability `settings`) und
// „Nutzeraktion ‚Alle lokalen Daten löschen'" (Capability `data-and-storage`).
// Die Tabelle aller Speicherorte steht in design.md des Changes
// `einstellungen-infos-und-loeschen`. Wer einen neuen Speicherort anlegt,
// ergänzt ihn hier.
//
// Jeder Schritt läuft für sich: Scheitert einer, laufen die übrigen trotzdem,
// und der gescheiterte Bereich wird zurückgemeldet (SEC-F-060). Danach muss die
// JavaScript-Laufzeit neu starten, damit kein Stand im Arbeitsspeicher bleibt.

import { Platform } from 'react-native';
import notifee from '@notifee/react-native';
import type { QueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';

import { lieblingsgerichtAbgleichAbmelden } from '@/areas/canteen/registerBackgroundTask';
import { ticketLoeschen } from '@/areas/semester-ticket/ticketAblage';
import { clearSession } from '@/auth/tokenStore';
import { logError } from '@/errors/AppError';
import { queryPersister } from '@/state/queryClient';
import { clearAll } from '@/storage/kv';
import { sperreSchreibvorgaenge } from '@/storage/loeschsperre';

export type Loeschbereich =
  | 'ticket'
  | 'zwischendateien'
  | 'anmeldung'
  | 'appDaten'
  | 'zwischenspeicher'
  | 'benachrichtigungen'
  | 'hintergrundaufgabe';

/** Dateien der obersten Cache-Ebene: Zwischenstände des Ticket-Imports und Renderns. */
function zwischendateienLoeschen(): void {
  let fehler: unknown;
  for (const eintrag of Paths.cache.list()) {
    if (!(eintrag instanceof File)) continue;
    try {
      eintrag.delete();
    } catch (error) {
      fehler = error;
    }
  }
  if (fehler) throw fehler;
}

/** Löscht alle lokalen Daten und liefert die Bereiche, die nicht gelöscht wurden. */
export async function loescheLokaleDaten(client: QueryClient): Promise<Loeschbereich[]> {
  sperreSchreibvorgaenge();
  // Wartende Schreibvorgänge dürfen nicht mehr abgehen.
  client.getMutationCache().clear();

  const nativ = Platform.OS !== 'web';
  // Sensibelstes zuerst.
  const schritte: [Loeschbereich, boolean, () => unknown][] = [
    ['ticket', nativ, ticketLoeschen],
    ['zwischendateien', nativ, zwischendateienLoeschen],
    ['anmeldung', true, clearSession],
    ['appDaten', true, clearAll],
    ['zwischenspeicher', true, async () => {
      await client.cancelQueries();
      client.clear();
      await queryPersister.removeClient();
    }],
    ['benachrichtigungen', nativ, () => notifee.cancelAllNotifications()],
    ['hintergrundaufgabe', nativ, lieblingsgerichtAbgleichAbmelden],
  ];

  const gescheitert: Loeschbereich[] = [];
  for (const [bereich, anwendbar, ausfuehren] of schritte) {
    if (!anwendbar) continue;
    try {
      await ausfuehren();
    } catch (error) {
      logError(`datenLoeschen.${bereich}`, error);
      gescheitert.push(bereich);
    }
  }
  return gescheitert;
}
