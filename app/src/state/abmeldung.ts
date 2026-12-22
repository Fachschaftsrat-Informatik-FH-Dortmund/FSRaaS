// Ausdrückliches Abmelden verwirft die eigenen Bewertungen samt wartender
// Aufträge (Requirements „Wartende Bewertungen gehören zum Konto" und
// „Gerätelokale Spiegelung der eigenen Bewertungen"). Ein bloßer Ablauf der
// Sitzung ruft das nicht auf.

import type { QueryClient } from '@tanstack/react-query';

import { BEWERTUNGS_ARTEN, loescheSpiegel } from '@/areas/canteen/eigeneBewertungen';
import { logError } from '@/errors/AppError';
import { leseWarteschlange, verwirf } from './schreibwarteschlange';

export async function raeumeEigeneDatenBeimAbmelden(client: QueryClient): Promise<void> {
  for (const eintrag of leseWarteschlange(client, BEWERTUNGS_ARTEN)) verwirf(client, eintrag);
  await loescheSpiegel().catch((error: unknown) => logError('abmeldung.bewertungen', error));
}
