import { RefreshControl } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { writeJson } from '@/storage/kv';
import { ThemeProvider } from '@/theme';
import { __resetScheduleEntriesForTest, readScheduleEntries } from '../planStore';
import { alsPlanEintrag, type Pruefungstermin } from '../pruefungen';
import { __resetPruefungsAbgleichForTest } from '../pruefungsAbgleich';
import type { OfficialPlanEntry, PlanEntry } from '../typen';
import { PruefungsHinweis } from '../ui/PruefungsHinweis';
import { PruefungenScreen } from './PruefungenScreen';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));

const mockGet = jest.fn();
jest.mock('@/net/geschuetzt', () => ({
  geschuetzteApi: { GET: (pfad: string) => mockGet(pfad) },
}));
// Die Sperre selbst prüft `PruefungenZugang.test.tsx`; hier ist die Person berechtigt.
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signed-in', istFb4Angehoerig: true }),
}));

const iso = (tag: number, stunde: number) => new Date(2099, 1, tag, stunde).toISOString();

const ST: Pruefungstermin = {
  modulnummer: '42012',
  bezeichnung: 'Softwaretechnik 1',
  raeume: ['A.E.01'],
  beginn: iso(8, 9),
  ende: iso(8, 11),
};
const MATHE: Pruefungstermin = { ...ST, modulnummer: '41107', bezeichnung: 'Mathematik 2', raeume: [] };

const VERANSTALTUNG: OfficialPlanEntry = {
  kind: 'offiziell',
  id: 'v1',
  deaktiviertBis: null,
  color: '#1E88E5',
  weekday: 'Wed',
  timeBeginMin: 480,
  timeEndMin: 570,
  gruppenzugehoerig: true,
  abweichendeGruppe: false,
  akzeptierteKonflikte: [],
  gueltigVon: null,
  gueltigBis: null,
  courseId: '42012',
  name: 'Softwaretechnik 1',
  courseType: 'V',
  lecturerName: 'P',
  studentSet: '*',
  roomId: 'A',
};

let bestand: Pruefungstermin[];
let stand: string;
let bestandFehler: { status: number; code: string } | null;

function antwort(pfad: string) {
  if (pfad === '/stundenplan/pruefungsplan/stand') {
    return Promise.resolve({ data: { geaendertAm: stand }, response: { ok: true, status: 200 } });
  }
  if (bestandFehler) {
    return Promise.resolve({
      error: { ...bestandFehler, title: 'Fehler' },
      response: { ok: false, status: bestandFehler.status },
    });
  }
  return Promise.resolve({
    data: {
      pruefungen: bestand,
      vollstaendigkeit: {
        quelle: 'raumplan',
        vollstaendig: false,
        abdeckungAnteil: 0.7033,
        abdeckungGemessenAm: '2026-09-07',
      },
      standAlter: { abgerufenAm: new Date().toISOString() },
    },
    response: { ok: true, status: 200 },
  });
}

let client: QueryClient;

function zeige(kind: React.ReactNode, vorbelegen?: (c: QueryClient) => void) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vorbelegen?.(client);
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>{kind}</ThemeProvider>
    </QueryClientProvider>,
  );
}

async function seed(entries: PlanEntry[], zuletzt: string | null = null) {
  await AsyncStorage.clear();
  await writeJson('scheduleEntries', entries);
  await writeJson('schedulePruefungsAbgleich', zuletzt);
  __resetScheduleEntriesForTest();
  __resetPruefungsAbgleichForTest();
}

const gemerkt = async () => JSON.parse((await AsyncStorage.getItem('fb4:schedulePruefungsAbgleich')) ?? 'null');

beforeEach(async () => {
  jest.clearAllMocks();
  mockParams = {};
  bestand = [ST, MATHE];
  stand = 'stand-2';
  bestandFehler = null;
  mockGet.mockImplementation(antwort);
  await seed([VERANSTALTUNG]);
});

afterEach(() => {
  cleanup();
  client.clear();
});

describe('Auswahl aus dem offiziellen Prüfungsplan', () => {
  it('zeigt ohne Suchtext die Prüfungen zu den eigenen Veranstaltungen samt Unvollständigkeit', async () => {
    zeige(<PruefungenScreen />);
    await waitFor(() => expect(screen.getByText('Softwaretechnik 1')).toBeTruthy());

    expect(screen.queryByText('Mathematik 2')).toBeNull();
    expect(screen.getByText(/rund 70 % .*07\.09\.2026/)).toBeTruthy();
  });

  it('findet Nachholprüfungen über die Suche und zeigt einen fehlenden Raum', async () => {
    zeige(<PruefungenScreen />);
    await waitFor(() => expect(screen.getByText('Softwaretechnik 1')).toBeTruthy());

    fireEvent.changeText(screen.getByLabelText('Prüfung suchen'), 'mathe');

    expect(screen.getByText('Mathematik 2')).toBeTruthy();
    expect(screen.getByText('Raum nicht angegeben')).toBeTruthy();
    expect(screen.queryByText('Softwaretechnik 1')).toBeNull();
  });

  it('übernimmt eine Prüfung in den Plan, leert den Abgleichsstand und entfernt sie wieder', async () => {
    await seed([VERANSTALTUNG], 'stand-1');
    zeige(<PruefungenScreen />);
    await waitFor(() => expect(screen.getByText('In meinen Plan übernehmen')).toBeTruthy());

    fireEvent.press(screen.getByText('In meinen Plan übernehmen'));

    await waitFor(async () => expect((await readScheduleEntries()).map((e) => e.kind)).toEqual(['offiziell', 'pruefung']));
    expect(await gemerkt()).toBeNull();

    fireEvent.press(screen.getByText('Aus meinem Plan entfernen'));
    await waitFor(async () => expect((await readScheduleEntries()).map((e) => e.id)).toEqual(['v1']));
  });

  it('leert den Abgleichsstand auch, wenn schon eine künftige Prüfung im Plan steht', async () => {
    await seed([VERANSTALTUNG, alsPlanEintrag(MATHE, 'p2')], 'stand-1');
    zeige(<PruefungenScreen />);
    await waitFor(() => expect(screen.getByText('In meinen Plan übernehmen')).toBeTruthy());

    fireEvent.press(screen.getByText('In meinen Plan übernehmen'));

    await waitFor(async () => expect(await readScheduleEntries()).toHaveLength(3));
    expect(await gemerkt()).toBeNull();
  });

  it('belegt die Suche aus dem Aufruf vor und weist auch eine leere Trefferliste als unvollständig aus', async () => {
    mockParams = { suche: '99999' };
    zeige(<PruefungenScreen />);

    await waitFor(() => expect(screen.getByText('Keine Prüfung passt zu deiner Suche.')).toBeTruthy());
    expect(screen.getByText(/nicht vollständig/)).toBeTruthy();
  });

  it('erklärt einen noch fehlenden Bestand, statt eine leere Liste zu zeigen', async () => {
    bestandFehler = { status: 503, code: 'pruefungsbestand_nicht_verfuegbar' };
    zeige(<PruefungenScreen />);

    await waitFor(() => expect(screen.getByText('Noch keine Prüfungstermine')).toBeTruthy());
    expect(screen.queryByText('Zu deinen Veranstaltungen')).toBeNull();
  });
});

describe('Benachrichtigung bei Prüfungsplan-Aktualisierung', () => {
  const EINTRAG = alsPlanEintrag(ST, 'p1');
  const NEU = { ...ST, beginn: iso(9, 9), ende: iso(9, 11), raeume: ['B.E.02'] };

  it('schreibt den Stand ohne Hinweis fort, wenn nichts betroffen ist', async () => {
    await seed([EINTRAG], 'stand-1');
    zeige(<PruefungsHinweis />);

    await waitFor(async () => expect(await gemerkt()).toBe('stand-2'));
    expect(screen.queryByText('Verstanden')).toBeNull();
  });

  it('lädt den Bestand nicht, solange der Stand abgeglichen ist', async () => {
    await seed([EINTRAG], 'stand-2');
    zeige(<PruefungsHinweis />);

    await waitFor(() => expect(mockGet).toHaveBeenCalledWith('/stundenplan/pruefungsplan/stand'));
    expect(mockGet).not.toHaveBeenCalledWith('/stundenplan/pruefungsplan');
  });

  it('nennt alte und neue Angaben und ändert erst auf „Übernehmen"', async () => {
    await seed([EINTRAG], 'stand-1');
    bestand = [NEU];
    zeige(<PruefungsHinweis />);

    await waitFor(() => expect(screen.getByText(/hat sich geändert/)).toBeTruthy());
    expect(screen.getByText(/^Bisher: .*08\.02\.2099.*A\.E\.01/)).toBeTruthy();
    expect(screen.getByText(/^Neu: .*09\.02\.2099.*B\.E\.02/)).toBeTruthy();
    expect(await readScheduleEntries()).toEqual([EINTRAG]);
    expect(await gemerkt()).toBe('stand-1');

    fireEvent.press(screen.getByText('Übernehmen'));

    await waitFor(async () => expect(await gemerkt()).toBe('stand-2'));
    expect(await readScheduleEntries()).toEqual([alsPlanEintrag(NEU, 'p1')]);
    expect(screen.queryByText('Verstanden')).toBeNull();
  });

  it('belässt eine entfallene Prüfung im Plan und schreibt den Stand erst mit „Verstanden" fort', async () => {
    await seed([EINTRAG], 'stand-1');
    bestand = [MATHE];
    zeige(<PruefungsHinweis />);

    await waitFor(() => expect(screen.getByText(/nicht mehr zu finden/)).toBeTruthy());
    expect(screen.queryByText('Übernehmen')).toBeNull();
    expect(await gemerkt()).toBe('stand-1');

    fireEvent.press(screen.getByText('Verstanden'));

    await waitFor(async () => expect(await gemerkt()).toBe('stand-2'));
    expect(await readScheduleEntries()).toEqual([EINTRAG]);
    expect(screen.queryByText(/nicht mehr zu finden/)).toBeNull();
  });

  it('zeigt einen offenen Hinweis nach einem Neustart mit frischem Zwischenspeicher wieder', async () => {
    await seed([EINTRAG], 'stand-1');
    bestand = [NEU];
    const { data } = (await antwort('/stundenplan/pruefungsplan')) as { data: unknown };
    zeige(<PruefungsHinweis />, (c) => {
      c.setQueryData(['pruefungsplanStand'], 'stand-2');
      c.setQueryData(['pruefungsbestand', 'abgleich', 'stand-2'], data);
    });

    await waitFor(() => expect(screen.getByText(/hat sich geändert/)).toBeTruthy());
  });

  it('nennt mehrere Kandidaten und bietet keine Übernahme an', async () => {
    await seed([EINTRAG], 'stand-1');
    bestand = [NEU, { ...NEU, beginn: iso(20, 9), ende: iso(20, 11) }];
    zeige(<PruefungsHinweis />);

    await waitFor(() => expect(screen.getByText(/mehrere neue Termine/)).toBeTruthy());
    expect(screen.getAllByText(/^Möglich: /)).toHaveLength(2);
    expect(screen.queryByText('Übernehmen')).toBeNull();
  });

  it('schreibt den Stand bei einem Fehler im Abgleich nicht fort und sagt es', async () => {
    await seed([EINTRAG], 'stand-1');
    bestandFehler = { status: 500, code: 'internal' };
    jest.spyOn(console, 'error').mockImplementation(() => {});
    zeige(<PruefungsHinweis />);

    await waitFor(() => expect(screen.getByText(/konnten nicht/)).toBeTruthy());
    expect(await gemerkt()).toBe('stand-1');
    expect(await readScheduleEntries()).toEqual([EINTRAG]);
  });
});

describe('Manuelle Aktualisierungsgeste für abrufbare entfernte Daten', () => {
  it('ruft den Prüfungsbestand durch Ziehen und über die Aktion neu ab', async () => {
    zeige(<PruefungenScreen />);
    await screen.findByText('Softwaretechnik 1');
    const abrufe = () => mockGet.mock.calls.filter(([p]) => p === '/stundenplan/pruefungsplan').length;

    const vorher = abrufe();
    fireEvent(screen.UNSAFE_getByType(RefreshControl), 'refresh');
    await waitFor(() => expect(abrufe()).toBe(vorher + 1));
    fireEvent.press(screen.getByRole('button', { name: 'Aktualisieren' }));
    await waitFor(() => expect(abrufe()).toBe(vorher + 2));
  });
});
