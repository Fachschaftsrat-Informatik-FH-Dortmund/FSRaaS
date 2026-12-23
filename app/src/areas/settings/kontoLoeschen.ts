// Ablauf der Kontolöschung (Capability `identity-and-moderation`, Requirement
// „Kontolöschung beim Identitätsanbieter"). Reihenfolge und Nachweis begründet
// design.md des Changes `kontoloeschung`: Erst neu anmelden, dann die Bewertungen
// vom Konto trennen, dann löscht die Person das Konto beim Identitätsanbieter.

import { onlineManager, type QueryClient } from '@tanstack/react-query';

import { EIGENE_ABFRAGE } from '@/areas/canteen/bewertungen';
import type { AuthValue } from '@/auth/AuthProvider';
import { ANMELDUNG_ABGEBROCHEN, oeffneKontoLoeschseite } from '@/auth/oidc';
import { AppError, logError } from '@/errors/AppError';
import { geschuetzteApi } from '@/net/geschuetzt';
import { problemToAppError } from '@/net/problem';
import { raeumeEigeneDatenBeimAbmelden } from '@/state/abmeldung';

export type Loeschergebnis =
  | { art: 'geloescht' }
  /** Anmeldung abgebrochen, nichts verändert. */
  | { art: 'abgebrochen' }
  | { art: 'anderesKonto' }
  /** Vor der Löschseite gescheitert; das Konto besteht. */
  | { art: 'fehler'; grund: string }
  /** Löschseite ohne Bestätigung geschlossen: Konto besteht, Bewertungen sind anonym. */
  | { art: 'besteht' }
  | { art: 'unklar' };

type Anmeldung = Pick<AuthValue, 'erneutAnmelden' | 'sitzungGilt' | 'verwerfeSitzung'>;

async function trenneBewertungen(client: QueryClient): Promise<void> {
  // Zuerst die wartenden Aufträge: Sonst entstünde danach noch eine Bewertung mit Kontobezug.
  await raeumeEigeneDatenBeimAbmelden(client);
  const { error, response } = await geschuetzteApi.DELETE('/konto/daten');
  if (!response.ok) throw problemToAppError(response.status, error);
  await client.invalidateQueries({ queryKey: [EIGENE_ABFRAGE] });
}

export async function loescheKonto(client: QueryClient, auth: Anmeldung): Promise<Loeschergebnis> {
  if (!onlineManager.isOnline()) return { art: 'fehler', grund: 'error.offline' };

  try {
    if (!(await auth.erneutAnmelden())) return { art: 'anderesKonto' };
    await trenneBewertungen(client);
  } catch (error) {
    const fehler = AppError.from(error);
    if (fehler.message === ANMELDUNG_ABGEBROCHEN) return { art: 'abgebrochen' };
    logError('kontoLoeschen.vorbereitung', error);
    return { art: 'fehler', grund: fehler.message };
  }

  let bestaetigt = false;
  try {
    bestaetigt = await oeffneKontoLoeschseite();
  } catch (error) {
    // Ob die Seite noch etwas bewirkt hat, klärt die Prüfung der Sitzung.
    logError('kontoLoeschen.seite', error);
  }

  if (bestaetigt) {
    // Das Konto ist weg; ein Fehler beim Aufräumen ändert daran nichts.
    await auth.verwerfeSitzung().catch((error: unknown) => logError('kontoLoeschen.sitzung', error));
    return { art: 'geloescht' };
  }
  try {
    return { art: (await auth.sitzungGilt()) ? 'besteht' : 'unklar' };
  } catch (error) {
    logError('kontoLoeschen.pruefung', error);
    return { art: 'unklar' };
  }
}
