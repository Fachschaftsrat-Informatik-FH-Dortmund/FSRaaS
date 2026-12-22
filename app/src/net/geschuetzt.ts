// Client für die Stundenplan- und Raumdaten, die nur Berechtigte sehen
// (ADR 0022). Nur er sendet das Zugriffstoken; der öffentliche Client `api`
// bleibt ohne. Auch außerhalb von React nutzbar (Offline-Schreib-Warteschlange):
// Der AuthProvider meldet dafür seine `getAccessToken`-Funktion hier an.

import { AppError } from '@/errors/AppError';
import { backendClient } from './client';

export type Tokengeber = () => Promise<string | null>;

let tokengeber: Tokengeber | null = null;

/** Meldet die Token-Quelle an; die Rückgabe meldet sie wieder ab. */
export function meldeTokengeberAn(geber: Tokengeber): () => void {
  tokengeber = geber;
  return () => {
    if (tokengeber === geber) tokengeber = null;
  };
}

function geschuetzterClient() {
  const client = backendClient();
  client.use({
    async onRequest({ request }) {
      // Ein vorübergehend gescheitertes Erneuern wirft hier selbst und geht
      // unverändert (wiederholbar) an den Aufrufer.
      const token = await tokengeber?.();
      // Ohne Sitzung geht keine Anfrage hinaus.
      if (!token) {
        throw new AppError({ kind: 'auth', message: 'error.anmeldungNoetig', retryable: false });
      }
      request.headers.set('Authorization', `Bearer ${token}`);
      return request;
    },
  });
  return client;
}

export const geschuetzteApi = geschuetzterClient();
