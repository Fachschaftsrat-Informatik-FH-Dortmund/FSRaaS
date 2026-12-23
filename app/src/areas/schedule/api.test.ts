import { dehydrate, hydrate, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';

import { AppError } from '@/errors/AppError';
import { geschuetzteApi } from '@/net/geschuetzt';
import { verwerfeGeschuetzteAbfragen } from '@/state/geschuetzteAbfragen';
import { useStudiengaenge, useTermineFuerEndpunkte, useWahlpflichtTermine } from './api';

let mockBerechtigt = true;
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: mockBerechtigt ? 'signed-in' : 'signed-out', istFb4Angehoerig: mockBerechtigt }),
}));
jest.mock('@/net/geschuetzt', () => ({ geschuetzteApi: { GET: jest.fn() } }));

jest.mock('@/net/client', () => ({
  api: { GET: jest.fn() },
  unwrap: jest.fn((r: { data?: unknown; error?: unknown }) => {
    if (r.error !== undefined) throw r.error;
    return r.data;
  }),
}));

// TanStack Query plant für jede Query ohne Beobachter einen echten `setTimeout`
// über die volle `gcTime`; sehr kurze Werte verhindern, dass der Testprozess
// daran hängen bleibt. Die Tests zum Zwischenspeicher setzen `gcTime` selbst.
jest.mock('@/cache/ttl', () => ({
  staleTime: () => 0,
  gcTime: () => 60_000,
}));

const clients: QueryClient[] = [];

afterEach(() => {
  cleanup();
  for (const client of clients) client.clear();
  clients.length = 0;
});

function neuerClient() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return client;
}

function wrapper(client: QueryClient = neuerClient()) {
  return function TestWrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client }, children);
  };
}

const terminAntwort = (name: string) => ({
  name,
  courseId: '42012',
  courseType: 'V',
  studentSet: '*',
  weekday: 'Mon',
  timeBegin: '0800',
  timeEnd: '0930',
  lecturerName: 'Beispiel',
  roomId: 'A.1.01',
});

const STAND = { abgerufenAm: '2026-12-20T06:00:00Z', quelleErreichbar: true };
const STUDIENGANG = { kurzname: 'INPBPI', name: 'Praktische Informatik', po: '2019', fachsemester: ['2', '4'] };
const nichtErreichbar = () => new AppError({ kind: 'server', status: 503, message: 'x', retryable: true });

const mockGet = geschuetzteApi.GET as jest.Mock;

/** Antwortet je Pfad; `studiengaenge`/`termine` null steht für einen Ausfall. */
function backend(studiengaenge: unknown[] | null, standAlter: object = STAND) {
  mockGet.mockImplementation((pfad: string, optionen?: { params: { path: { kurzname: string } } }) => {
    if (studiengaenge === null) return Promise.resolve({ error: nichtErreichbar() });
    if (pfad === '/stundenplan/studiengaenge') return Promise.resolve({ data: { studiengaenge, standAlter } });
    const kurzname = optionen!.params.path.kurzname;
    return Promise.resolve({ data: { termine: [terminAntwort(`Termin ${kurzname}`)], standAlter } });
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockBerechtigt = true;
});

describe('Terminabruf nach Auswahl', () => {
  it('Mehrere Endpunkte gewählt: führt drei Abrufe beim eigenen Backend durch und vereinigt deren Termine', async () => {
    backend([STUDIENGANG]);

    const { result } = renderHook(
      () =>
        useTermineFuerEndpunkte([
          { sname: 'INPBPI', name: 'Bachelor Informatik (StgPO 2019)' },
          { sname: 'Blockwoche1', name: 'Blockwoche 1 (13.04.-17.04.2026)' },
          { sname: 'TUPB', name: 'Tutorien' },
        ]),
      { wrapper: wrapper() },
    );
    await waitFor(() => expect(result.current.alleGeladen).toBe(true));

    expect(mockGet).toHaveBeenCalledTimes(3);
    for (const kurzname of ['INPBPI', 'Blockwoche1', 'TUPB']) {
      expect(mockGet).toHaveBeenCalledWith('/stundenplan/studiengaenge/{kurzname}/termine', {
        params: { path: { kurzname } },
      });
    }
    expect(result.current.termine.map((t) => [t.name, t.weekday, t.timeBeginMin])).toEqual([
      ['Termin INPBPI', 'Mon', 480],
      ['Termin Blockwoche1', 'Mon', 480],
      ['Termin TUPB', 'Mon', 480],
    ]);
  });

  it('Termine nach Auswahl: wendet den aus dem Endpunktnamen gelesenen Gültigkeitszeitraum an', async () => {
    backend([STUDIENGANG]);

    const { result } = renderHook(
      () => useTermineFuerEndpunkte([{ sname: 'Blockwoche1', name: 'Blockwoche 1 (13.04.-17.04.2026)' }]),
      { wrapper: wrapper() },
    );
    await waitFor(() => expect(result.current.alleGeladen).toBe(true));

    expect(new Date(result.current.termine[0]!.gueltigVon! * 1000).toISOString().slice(0, 10)).toBe('2026-04-13');
  });
});

describe('SCHED-F-400 Wahlpflicht-Sammelkategorie', () => {
  it('ruft die Termine des Endpunkts WFPB ab', async () => {
    backend([STUDIENGANG]);

    const { result } = renderHook(() => useWahlpflichtTermine(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockGet).toHaveBeenCalledWith('/stundenplan/studiengaenge/{kurzname}/termine', {
      params: { path: { kurzname: 'WFPB' } },
    });
    expect(result.current.data).toHaveLength(1);
  });
});

describe('Auswahl der Endpunkte des Lehrangebots', () => {
  it('bildet die Antwort des Backends ab; po "NULL" gilt wie keine Prüfungsordnung', async () => {
    backend([STUDIENGANG, { kurzname: 'FemINF', name: 'FemInf', po: 'NULL', fachsemester: ['*'] }]);

    const { result } = renderHook(() => useStudiengaenge(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.bestaetigt).toBe(true));

    expect(result.current.studiengaenge).toEqual([
      { sname: 'INPBPI', name: 'Praktische Informatik', grades: ['2', '4'], po: '2019' },
      { sname: 'FemINF', name: 'FemInf', grades: ['*'], po: null },
    ]);
    expect(result.current.standZeitpunkt).toBeNull();
  });
});

describe('Letzter Stand des Lehrangebots bei Ausfall', () => {
  it('Backend nicht erreichbar: behält die früher geladene Liste und nennt den Zeitpunkt ihres Stands', async () => {
    const client = neuerClient();
    backend([STUDIENGANG]);
    const { result } = renderHook(() => useStudiengaenge(), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.bestaetigt).toBe(true));

    backend(null);
    act(() => {
      result.current.zustand.refetch();
    });
    await waitFor(() => expect(result.current.standZeitpunkt).not.toBeNull());

    expect(result.current.standZeitpunkt).toBe(Date.parse(STAND.abgerufenAm));
    expect(result.current.studiengaenge.map((s) => s.sname)).toEqual(['INPBPI']);
    expect(result.current.zustand.isError).toBe(false);
    expect(result.current.bestaetigt).toBe(false);
  });

  it('Backend liefert einen älteren Stand: nennt den Zeitpunkt dieses Stands', async () => {
    backend([STUDIENGANG], { abgerufenAm: '2026-12-01T06:00:00Z', quelleErreichbar: false });

    const { result } = renderHook(() => useStudiengaenge(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.studiengaenge).toHaveLength(1));

    expect(result.current.standZeitpunkt).toBe(Date.parse('2026-12-01T06:00:00Z'));
    expect(result.current.bestaetigt).toBe(false);
  });

  it('Kein Stand vorhanden: meldet die Quelle als nicht erreichbar, wiederholbar und ohne Leerzustand', async () => {
    backend(null);

    const { result } = renderHook(() => useStudiengaenge(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.zustand.isError).toBe(true));

    expect(result.current.zustand.data).toBeUndefined();
    expect(result.current.standZeitpunkt).toBeNull();
    expect(result.current.zustand.error).toMatchObject({ message: 'error.fbws', retryable: true });
  });

  it('behält auch die Termine eines nicht auffrischbaren Endpunkts und nennt deren Alter', async () => {
    backend([STUDIENGANG]);
    const { result } = renderHook(() => useTermineFuerEndpunkte([{ sname: 'INPBPI', name: 'Informatik' }]), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.alleGeladen).toBe(true));
    expect(result.current.veraltetSeit).toBeNull();

    backend(null);
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.veraltetSeit).not.toBeNull());

    expect(result.current.termine).toHaveLength(1);
  });
});

// Vor der Umstellung gespeicherter Zwischenspeicher: Liste unter dem alten
// Schlüssel, Termine unter unverändertem Schlüssel und in unveränderter Form.
const ALTE_LISTE = [{ sname: 'INPBPI', name: 'Praktische Informatik', grades: ['2'], po: '2019' }];
const ALTER_TERMIN = {
  courseId: '42012',
  name: 'Algorithmen',
  courseType: 'V',
  lecturerName: 'Beispiel',
  studentSet: '*',
  roomId: 'A.1.01',
  weekday: 'Mon',
  timeBeginMin: 480,
  timeEndMin: 570,
  gueltigVon: null,
  gueltigBis: null,
};

/** Spielt den Weg über den Persister nach: speichern, als JSON ablegen, wiederherstellen. */
function alterZwischenspeicher(): QueryClient {
  const alt = neuerClient();
  alt.setQueryData(['stundenplanStudiengaenge', 'fbws'], ALTE_LISTE);
  alt.setQueryData(['stundenplanTermine', 'INPBPI', '*'], [ALTER_TERMIN]);
  const client = neuerClient();
  hydrate(client, JSON.parse(JSON.stringify(dehydrate(alt))));
  return client;
}

const useBeides = () => ({
  liste: useStudiengaenge(),
  bestand: useTermineFuerEndpunkte([{ sname: 'INPBPI', name: 'Praktische Informatik' }]),
});

describe('Einrichtung des Stundenplans nur nach Anmeldung', () => {
  it('liest einen vor der Umstellung geladenen Bestand ohne Anmeldung, ohne abzurufen', async () => {
    mockBerechtigt = false;
    const { result } = renderHook(useBeides, { wrapper: wrapper(alterZwischenspeicher()) });

    expect(result.current.liste.studiengaenge).toEqual(ALTE_LISTE);
    expect(result.current.bestand.termine).toEqual([ALTER_TERMIN]);
    expect(result.current.liste.zustand.isError).toBe(false);
    act(() => {
      result.current.liste.zustand.refetch();
      result.current.bestand.refetch();
    });
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('zeigt den alten Bestand weiter, solange das Backend noch keinen liefert', async () => {
    backend(null);
    const { result } = renderHook(useBeides, { wrapper: wrapper(alterZwischenspeicher()) });
    await waitFor(() => expect(result.current.liste.standZeitpunkt).not.toBeNull());

    expect(result.current.liste.studiengaenge).toEqual(ALTE_LISTE);
    expect(result.current.liste.bestaetigt).toBe(false);
  });

  it('ohne Anmeldung und ohne Stand: weder Fehler noch dauerhaftes Laden, kein Abruf', () => {
    mockBerechtigt = false;
    const { result } = renderHook(useBeides, { wrapper: wrapper() });

    expect(result.current.liste.zustand).toMatchObject({ isPending: false, isError: false });
    expect(result.current.bestand).toMatchObject({ isPending: false, isError: false, alleGeladen: false });
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('Stundenplan nach dem Abmelden: Liste und Termine bleiben gespeichert', async () => {
    const client = neuerClient();
    backend([STUDIENGANG]);
    const { result, rerender } = renderHook(useBeides, { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.bestand.alleGeladen).toBe(true));

    mockBerechtigt = false;
    verwerfeGeschuetzteAbfragen(client);
    rerender({});

    expect(result.current.liste.studiengaenge).toHaveLength(1);
    expect(result.current.bestand.termine).toHaveLength(1);
    expect(client.getQueryData(['stundenplanTermine', 'INPBPI', '*'])).toHaveLength(1);
  });
});
