import { skipToken, useQueries, useQuery } from '@tanstack/react-query';

import type { components } from '@/api/generated/schema';
import { useAuth } from '@/auth/AuthProvider';
import { gcTime, staleTime } from '@/cache/ttl';
import { logError } from '@/errors/AppError';
import { api, unwrap } from '@/net/client';
import { geschuetzteApi } from '@/net/geschuetzt';
import { wendeGueltigkeitszeitraumAn } from './endpunktzeitraum';
import { normalizeOfficialTermine } from './normalize';
import { studiengaengeZustand } from './quellenZustand';
import type { FbwsStudiengang, OfficialTermin } from './typen';

// TanStack-Query-Hooks für den Stundenplan. Studiengänge und Termine kommen vom
// eigenen Backend und nur für Berechtigte (ADR 0022): Ohne Berechtigung sind
// die Abfragen abgeschaltet, ein zwischengespeicherter Stand bleibt nutzbar.
// Gültigkeitsdauer je Datenart aus `@/cache/ttl` (DATA-F-080).

export type { FbwsStudiengang };

interface StudiengangBestand {
  studiengaenge: FbwsStudiengang[];
  standAlter?: components['schemas']['StandAlter'];
}

/** Schlüssel des Stands aus der Zeit des Direktabrufs; er wird nur noch gelesen. */
const ALTER_SCHLUESSEL = ['stundenplanStudiengaenge', 'fbws'];

function alsStudiengaenge(liste: components['schemas']['Studiengang'][]): FbwsStudiengang[] {
  return liste.flatMap((s) => {
    if (!s.kurzname || !s.name || !Array.isArray(s.fachsemester)) {
      logError('stundenplan.studiengang.form', new Error('unvollständiger Eintrag'));
      return [];
    }
    // INT-001 schreibt „keine Prüfungsordnung" auch als Zeichenkette "NULL".
    const po = s.po && s.po !== 'NULL' ? s.po : null;
    return [{ sname: s.kurzname, name: s.name, grades: s.fachsemester.map(String), po }];
  });
}

/**
 * Endpunkte des Lehrangebots. Requirement „Letzter Stand des Lehrangebots bei
 * Ausfall": `standZeitpunkt` nennt das Alter der gezeigten Liste, wenn sie sich
 * nicht auffrischen ließ oder das Backend selbst nur einen älteren Stand hat.
 * `bestaetigt` sagt, dass die Liste das aktuelle Angebot wiedergibt.
 */
export function useStudiengaenge() {
  const { status, istFb4Angehoerig } = useAuth();
  const query = useQuery<StudiengangBestand>({
    queryKey: ['stundenplanStudiengaenge', 'backend'],
    enabled: istFb4Angehoerig,
    staleTime: staleTime('studiengaenge'),
    gcTime: gcTime('studiengaenge'),
    queryFn: async () => {
      const antwort = unwrap(await geschuetzteApi.GET('/stundenplan/studiengaenge'));
      return { studiengaenge: alsStudiengaenge(antwort.studiengaenge), standAlter: antwort.standAlter };
    },
  });
  const vorUmstellung = useQuery<unknown>({
    queryKey: ALTER_SCHLUESSEL,
    queryFn: skipToken,
    gcTime: gcTime('studiengaenge'),
  });

  const alteListe = Array.isArray(vorUmstellung.data) ? (vorUmstellung.data as FbwsStudiengang[]) : undefined;
  const data = query.data?.studiengaenge ?? alteListe;
  const dataUpdatedAt = query.data ? query.dataUpdatedAt : vorUmstellung.dataUpdatedAt;
  const fehlgeschlagen = istFb4Angehoerig && query.isError;

  const zustand = studiengaengeZustand({
    data,
    // Eine abgeschaltete Abfrage gälte sonst dauerhaft als „lädt".
    isPending: istFb4Angehoerig ? query.isPending : status === 'loading',
    isError: fehlgeschlagen,
    isFetching: query.isFetching,
    isStale: query.isStale,
    error: query.error,
    dataUpdatedAt,
    // `refetch` liefe auch abgeschaltet.
    refetch: () => (istFb4Angehoerig ? query.refetch() : undefined),
  });

  const standAlter = query.data?.standAlter;
  const quelleAusgefallen = standAlter?.quelleErreichbar === false;
  const standZeitpunkt =
    data !== undefined && (fehlgeschlagen || quelleAusgefallen)
      ? Date.parse(standAlter?.abgerufenAm ?? '') || dataUpdatedAt
      : null;
  const bestaetigt = istFb4Angehoerig && query.data !== undefined && !query.isError && !quelleAusgefallen;

  return { studiengaenge: data ?? [], zustand, standZeitpunkt, bestaetigt, query };
}

async function holeTermine(sname: string): Promise<OfficialTermin[]> {
  const antwort = unwrap(
    await geschuetzteApi.GET('/stundenplan/studiengaenge/{kurzname}/termine', {
      params: { path: { kurzname: sname } },
    }),
  );
  return normalizeOfficialTermine(antwort.termine);
}

/**
 * Requirement „Terminabruf nach Auswahl": ein Abruf je gewähltem Endpunkt mit
 * allen Fachsemestern, Ergebnisse zu einem Auswahlbestand vereinigt. Je
 * Endpunkt wird zusätzlich der Gültigkeitszeitraum aus dessen Klarnamen
 * angewandt (`endpunktzeitraum.ts`) — nötig für die Blockwochen, deren Termine
 * das ganze Semester überspannen.
 */
export function useTermineFuerEndpunkte(endpunkte: readonly { sname: string; name: string }[]) {
  const { status, istFb4Angehoerig } = useAuth();
  const queries = useQueries({
    queries: endpunkte.map((e) => ({
      queryKey: ['stundenplanTermine', e.sname, '*'] as const,
      enabled: istFb4Angehoerig,
      staleTime: staleTime('stundenplanTermine'),
      gcTime: gcTime('stundenplanTermine'),
      queryFn: async () => wendeGueltigkeitszeitraumAn(await holeTermine(e.sname), e.name),
    })),
  });

  const alleGeladen = queries.every((q) => q.data !== undefined);
  const fehlgeschlagen = istFb4Angehoerig ? queries.filter((q) => q.isError) : [];
  const veraltet = fehlgeschlagen.filter((q) => q.data !== undefined);
  return {
    termine: queries.flatMap((q) => q.data ?? []),
    /** Je Endpunkt seine eigenen Termine — Grundlage von `kursbaum.baueModulliste` (Abschnitt je Fachsemester/Endpunkt). */
    perEndpunkt: endpunkte.map((e, i) => ({ sname: e.sname, name: e.name, termine: queries[i]?.data ?? [] })),
    alleGeladen,
    isPending: queries.some(
      (q) => q.data === undefined && (istFb4Angehoerig ? q.isPending : status === 'loading'),
    ),
    isError: fehlgeschlagen.length > 0,
    isFetching: queries.some((q) => q.isFetching),
    error: fehlgeschlagen[0]?.error,
    /** Alter des ältesten Stands, der sich nicht auffrischen ließ; sonst `null`. */
    veraltetSeit: veraltet.length > 0 ? Math.min(...veraltet.map((q) => q.dataUpdatedAt)) : null,
    refetch: () => {
      if (!istFb4Angehoerig) return;
      for (const q of queries) void q.refetch();
    },
  };
}

/**
 * SCHED-F-400: Termine der Sammelkategorie der Wahlpflichtmodule (`WFPB`) —
 * ein Endpunkt wie jeder andere.
 */
export function useWahlpflichtTermine() {
  const { istFb4Angehoerig } = useAuth();
  return useQuery<OfficialTermin[]>({
    queryKey: ['stundenplanTermine', 'WFPB', '*'],
    enabled: istFb4Angehoerig,
    staleTime: staleTime('stundenplanTermine'),
    gcTime: gcTime('stundenplanTermine'),
    queryFn: () => holeTermine('WFPB'),
  });
}

/**
 * Requirement „Kennzeichnung vorlesungsfreier Wochen": Semesterbeginn und
 * -ende aus den ferngepflegten Stammdaten (`GET /stammdaten`, API-F-230) als
 * Unix-Sekunden, wie `wochenrechnung.wocheAusserhalbVorlesungszeit` sie
 * erwartet. Fehlt eine der beiden Angaben, bleibt sie `null` — ohne bekannte
 * Vorlesungszeit erzeugt die Ansicht keinen Hinweis, statt einen Fehlalarm zu
 * riskieren.
 */
export function useVorlesungszeit() {
  return useQuery<{ von: number | null; bis: number | null }>({
    queryKey: ['stammdaten', 'vorlesungszeit'],
    staleTime: staleTime('stammdaten'),
    gcTime: gcTime('stammdaten'),
    queryFn: async () => {
      const stammdaten = unwrap(await api.GET('/stammdaten'));
      return {
        von: alsUnixSekunden(stammdaten.semestertermine.semesterBeginn),
        bis: alsUnixSekunden(stammdaten.semestertermine.semesterEnde),
      };
    },
  });
}

/** ISO-Datum `"YYYY-MM-DD"` als Unix-Sekunden zur Mittagszeit — zeitzonenunempfindlicher Vergleichspunkt. */
function alsUnixSekunden(datum: string | undefined): number | null {
  if (!datum) return null;
  const [y, m, d] = datum.split('-').map(Number);
  if (!y || !m || !d) return null;
  return Math.floor(new Date(y, m - 1, d, 12, 0, 0).getTime() / 1000);
}
