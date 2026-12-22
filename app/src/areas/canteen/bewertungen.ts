import { onlineManager, useQueries, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { components } from '@/api/generated/schema';
import { useAuth } from '@/auth/AuthProvider';
import { berlinZuUtc } from '@/areas/schedule/ics';
import { gcTime, staleTime } from '@/cache/ttl';
import { AppError, logError } from '@/errors/AppError';
import { api, unwrap } from '@/net/client';
import { geschuetzteApi } from '@/net/geschuetzt';
import { problemToAppError } from '@/net/problem';
import { aktuellesKonto } from '@/state/konto';
import {
  definiereSchreibvorgang,
  istWarteschlangenEintrag,
  leseWarteschlange,
  nimmZurueck,
  reiheEin,
  useSchreibwarteschlange,
  verwirf,
  type WarteschlangenEintrag,
} from '@/state/schreibwarteschlange';
import {
  ART_ABGEBEN,
  ART_AENDERN,
  ART_LOESCHEN,
  BEWERTUNGS_ARTEN,
  entferne,
  ersetzeDurchServerstand,
  leseSpiegel,
  trageEin,
  useSpiegel,
  vormerke,
  wirksameBewertungen,
  type BewertungsAuftrag,
  type EigeneBewertung,
  type Stufe,
} from './eigeneBewertungen';
import { isoHeute, verschiebe } from './tageswahl';

// Mensa-Bewertungen (Capability `canteen-ratings`): Lesen kontofrei, Schreiben
// über die Offline-Schreib-Warteschlange mit dem Konto, unter dem ausgelöst
// wurde.

export type Bewertungsuebersicht = components['schemas']['Bewertungsuebersicht'];

const UEBERSICHT = 'bewertungen';
/** Wird nicht persistiert (state/Providers.tsx) und beim Abmelden verworfen. */
export const EIGENE_ABFRAGE = 'eigeneBewertungen';

/** Kalendertag in Europe/Berlin. */
export function berlinTag(zeitpunkt: string | Date): string {
  const t = new Date(zeitpunkt);
  const utcTag = isoHeute(new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
  const folgetag = verschiebe(utcTag, 1);
  return t >= berlinZuUtc(folgetag, 0) ? folgetag : utcTag;
}

// -------------------------------------------------------------------- Lesen

/** Übersichten der Gerichte eines Tages über mehrere Mensen. Fehler bleiben hier. */
export function useBewertungen(mensaIds: string[], datum: string) {
  const ergebnisse = useQueries({
    queries: mensaIds.map((mensaId) => ({
      queryKey: [UEBERSICHT, mensaId, datum],
      enabled: Boolean(mensaId),
      staleTime: staleTime('bewertungen'),
      gcTime: gcTime('bewertungen'),
      queryFn: async () => {
        try {
          return unwrap(
            await api.GET('/mensen/{mensaId}/speiseplan/{datum}/bewertungen', {
              params: { path: { mensaId, datum } },
            }),
          ).bewertungen;
        } catch (error) {
          throw logError('mensa.bewertungen', error);
        }
      },
    })),
  });
  const karte = new Map<string, Bewertungsuebersicht>();
  for (const e of ergebnisse) for (const u of e.data ?? []) karte.set(u.gerichtSchluessel, u);
  const ohneStand = ergebnisse.filter((e) => e.data === undefined);
  return {
    karte,
    fehler: ohneStand.some((e) => e.isError),
    offline: ohneStand.some((e) => e.fetchStatus === 'paused'),
    laedt: ohneStand.some((e) => e.isPending && e.fetchStatus === 'fetching'),
    neuLaden: () => ergebnisse.forEach((e) => void e.refetch()),
  };
}

function eigeneAbfrage(kontoId: string) {
  return {
    queryKey: [EIGENE_ABFRAGE, kontoId],
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      try {
        const { bewertungen } = unwrap(await geschuetzteApi.GET('/bewertungen', { signal }));
        // Wurde der Abruf inzwischen abgebrochen (Übertragung, Abmeldung),
        // darf sein Stand nichts überschreiben.
        if (!signal.aborted) await ersetzeDurchServerstand(kontoId, bewertungen);
        return bewertungen;
      } catch (error) {
        throw logError('mensa.eigeneBewertungen', error);
      }
    },
  };
}

/** Gleicht die Spiegelung bei Anmeldung und beim Öffnen mit dem Backend ab. */
export function useEigeneBewertungenAbgleich() {
  const { status, kontoId } = useAuth();
  const abfrage = useQuery({
    ...eigeneAbfrage(kontoId ?? ''),
    enabled: status === 'signed-in' && Boolean(kontoId),
    refetchOnMount: 'always',
  });
  return { fehler: abfrage.isError, neuLaden: () => void abfrage.refetch() };
}

// -------------------------------------------------------------------- Schreiben

async function pruefeKonto(kontoId: string): Promise<void> {
  const aktuell = await aktuellesKonto();
  if (aktuell === kontoId) return;
  throw new AppError({
    kind: 'auth',
    ...(aktuell ? { code: 'anderes_konto' } : {}),
    message: 'error.anmeldungNoetig',
    retryable: false,
  });
}

/** Spiegelung fortschreiben und beide Abfragen erneuern. */
async function nachUebertragung(
  client: QueryClient,
  kontoId: string,
  fortschreiben: () => Promise<void>,
): Promise<void> {
  // Ein früher gestarteter Abruf darf das Ergebnis nicht überschreiben.
  await client.cancelQueries({ queryKey: [EIGENE_ABFRAGE] });
  // Inzwischen abgemeldet oder gewechselt: nichts mehr ablegen.
  if ((await aktuellesKonto()) === kontoId) await fortschreiben();
  void client.invalidateQueries({ queryKey: [EIGENE_ABFRAGE] });
  void client.invalidateQueries({ queryKey: [UEBERSICHT] });
}

export const bewertungAbgeben = definiereSchreibvorgang<BewertungsAuftrag, EigeneBewertung>(ART_ABGEBEN, {
  ausfuehren: async (auftrag) => {
    const n = auftrag.nutzdaten;
    await pruefeKonto(n.kontoId);
    return unwrap(
      await geschuetzteApi.POST('/bewertungen', {
        params: { header: { 'Idempotency-Key': auftrag.id } },
        body: { gerichtSchluessel: n.gerichtSchluessel, stufe: n.stufe!, abgegebenAm: auftrag.eingereihtAm },
      }),
    );
  },
  nachErfolg: (client, bewertung, { nutzdaten: n }) =>
    nachUebertragung(client, n.kontoId, () => trageEin(n.kontoId, bewertung)),
});

export const bewertungAendern = definiereSchreibvorgang<BewertungsAuftrag, EigeneBewertung>(ART_AENDERN, {
  ausfuehren: async ({ nutzdaten: n }) => {
    await pruefeKonto(n.kontoId);
    return unwrap(
      await geschuetzteApi.PUT('/bewertungen/{bewertungId}', {
        params: { path: { bewertungId: n.bewertungId! } },
        body: { stufe: n.stufe! },
      }),
    );
  },
  nachErfolg: (client, bewertung, { nutzdaten: n }) =>
    nachUebertragung(client, n.kontoId, () => trageEin(n.kontoId, bewertung)),
});

export const bewertungLoeschen = definiereSchreibvorgang<BewertungsAuftrag, null>(ART_LOESCHEN, {
  ausfuehren: async ({ nutzdaten: n }) => {
    await pruefeKonto(n.kontoId);
    const ergebnis = await geschuetzteApi.DELETE('/bewertungen/{bewertungId}', {
      params: { path: { bewertungId: n.bewertungId! } },
    });
    if (!ergebnis.response.ok) throw problemToAppError(ergebnis.response.status, ergebnis.error);
    return null;
  },
  nachErfolg: (client, _ergebnis, { nutzdaten: n }) =>
    nachUebertragung(client, n.kontoId, () => entferne(n.gerichtSchluessel)),
});

export function gleicheVormerkungenAb(client: QueryClient): void {
  vormerke(leseWarteschlange(client, BEWERTUNGS_ARTEN)).catch((error: unknown) =>
    logError('mensa.vormerken', error));
}

/**
 * Hält die Vormerkungen der Spiegelung zur Warteschlange passend, und holt nach
 * einem endgültigen Fehlschlag den Serverstand zurück. Vor der
 * Wiederherstellung aus dem Persister anmelden.
 */
export function beobachteBewertungsWarteschlange(client: QueryClient): () => void {
  return client.getMutationCache().subscribe((ereignis) => {
    const { mutation } = ereignis;
    if (!mutation || !istWarteschlangenEintrag(mutation)) return;
    if (!(BEWERTUNGS_ARTEN as readonly string[]).includes(String(mutation.options.mutationKey?.[1]))) return;
    if (ereignis.type !== 'added' && ereignis.type !== 'updated' && ereignis.type !== 'removed') return;
    gleicheVormerkungenAb(client);
    if (ereignis.type === 'updated' && ereignis.action.type === 'error') {
      void client.invalidateQueries({ queryKey: [EIGENE_ABFRAGE] });
    }
  });
}

// -------------------------------------------------------------------- Bedienung

/** Wirksame eigene Stufe je Gerichtsschlüssel. */
export function useEigeneStufen(): Record<string, Stufe> {
  const { kontoId } = useAuth();
  const spiegel = useSpiegel();
  const eintraege = useSchreibwarteschlange(BEWERTUNGS_ARTEN);
  return Object.fromEntries(
    Object.values(wirksameBewertungen(spiegel, eintraege, kontoId)).map(
      (b) => [b.gerichtSchluessel, b.stufe as Stufe],
    ),
  );
}

const nutzdaten = (e: WarteschlangenEintrag) => e.auftrag.nutzdaten as BewertungsAuftrag;

function auftraegeZu(client: QueryClient, gerichtSchluessel: string) {
  return leseWarteschlange(client, BEWERTUNGS_ARTEN).filter(
    (e) => nutzdaten(e).gerichtSchluessel === gerichtSchluessel,
  );
}

async function angemeldetesKonto(): Promise<string> {
  const kontoId = await aktuellesKonto();
  if (!kontoId) {
    throw new AppError({ kind: 'auth', message: 'error.anmeldungNoetig', retryable: false });
  }
  return kontoId;
}

export function useEigeneBewertung(gerichtSchluessel: string, name: string) {
  const client = useQueryClient();
  const { kontoId } = useAuth();
  const spiegel = useSpiegel();
  const alle = useSchreibwarteschlange(BEWERTUNGS_ARTEN);
  const eintraege = useMemo(
    () => alle.filter((e) => nutzdaten(e).gerichtSchluessel === gerichtSchluessel),
    [alle, gerichtSchluessel],
  );
  const bewertung = wirksameBewertungen(spiegel, eintraege, kontoId)[gerichtSchluessel];

  /** Heute schon bewertet: ändern; sonst neu abgeben. */
  const bewerte = async (stufe: Stufe): Promise<void> => {
    const konto = await angemeldetesKonto();
    const gespiegelt = await leseSpiegel();
    // Ab hier ohne Warten: Ein zweiter Antipper sieht den ersten Auftrag.
    const auftraege = auftraegeZu(client, gerichtSchluessel);
    const aktuell = wirksameBewertungen(gespiegelt, auftraege, konto)[gerichtSchluessel];
    for (const e of auftraege) if (e.zustand === 'fehlgeschlagen') verwirf(client, e);
    const basis = { kontoId: konto, gerichtSchluessel, name, stufe };
    if (aktuell && berlinTag(aktuell.abgegebenAm) === berlinTag(new Date())) {
      if (aktuell.stufe === stufe) return;
      reiheEin(client, bewertungAendern, { ...basis, bewertungId: aktuell.id, abgegebenAm: aktuell.abgegebenAm });
    } else {
      reiheEin(client, bewertungAbgeben, basis);
    }
  };

  /** Entfernt alle eigenen Bewertungen des Gerichts. */
  const loesche = async (): Promise<void> => {
    const konto = await angemeldetesKonto();
    const gespiegelt = await leseSpiegel();
    const auftraege = auftraegeZu(client, gerichtSchluessel).filter((e) => nutzdaten(e).kontoId === konto);
    // Jede Kennung, die das Backend kennen könnte, die neueste zuerst. Eine
    // unbekannte beantwortet es mit 204.
    const ids = new Set(
      [
        wirksameBewertungen(gespiegelt, auftraege, konto)[gerichtSchluessel]?.id,
        ...auftraege.filter((e) => e.art === ART_ABGEBEN).map((e) => e.auftrag.id),
        gespiegelt.kontoId === konto ? gespiegelt.bewertungen[gerichtSchluessel]?.id : undefined,
      ].filter((id): id is string => Boolean(id)),
    );
    for (const e of auftraege) {
      if (e.zustand === 'fehlgeschlagen') verwirf(client, e);
      else if (e.art !== ART_LOESCHEN) nimmZurueck(client, e.auftrag.id);
    }
    for (const bewertungId of ids) {
      reiheEin(client, bewertungLoeschen, { kontoId: konto, gerichtSchluessel, name, bewertungId });
    }
    await entferne(gerichtSchluessel);
  };

  /**
   * Nach „heute schon bewertet" (anderes Gerät): den Serverstand holen und die
   * dortige Bewertung auf die gewünschte Stufe ändern.
   */
  const aendereBestehende = async (fehlgeschlagen: WarteschlangenEintrag): Promise<void> => {
    const konto = await angemeldetesKonto();
    const stufe = nutzdaten(fehlgeschlagen).stufe!;
    // Ohne Netz bliebe der Abruf stumm stehen.
    if (!onlineManager.isOnline()) {
      throw new AppError({ kind: 'offline', message: 'error.offline', retryable: true });
    }
    await client.cancelQueries({ queryKey: [EIGENE_ABFRAGE] });
    const liste = await client.fetchQuery({ ...eigeneAbfrage(konto), staleTime: 0 });
    const bestehende = liste.find((b) => b.gerichtSchluessel === gerichtSchluessel);
    verwirf(client, fehlgeschlagen);
    if (bestehende && berlinTag(bestehende.abgegebenAm) === berlinTag(fehlgeschlagen.auftrag.eingereihtAm)) {
      if (bestehende.stufe === stufe) return;
      reiheEin(client, bewertungAendern, {
        kontoId: konto, gerichtSchluessel, name, stufe,
        bewertungId: bestehende.id, abgegebenAm: bestehende.abgegebenAm,
      });
    } else {
      await bewerte(stufe);
    }
  };

  return {
    bewertung,
    vonHeute: bewertung !== undefined && berlinTag(bewertung.abgegebenAm) === berlinTag(new Date()),
    wartet: eintraege.some((e) => e.zustand === 'wartend'),
    laeuft: eintraege.some((e) => e.zustand === 'laeuft'),
    fehlgeschlagen: eintraege.filter((e) => e.zustand === 'fehlgeschlagen'),
    bewerte,
    loesche,
    aendereBestehende,
  };
}
