import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';

import { staleTime } from '@/cache/ttl';
import { SCHREIBVORGAENGE } from '@/state/schreibvorgaenge';
import { registriereSchreibvorgaenge } from '@/state/schreibwarteschlange';
import { ThemeProvider } from '@/theme';
import type { Laufweg, Raum, RaumStatus } from '../api';
import { RoomFinderScreen } from './RoomFinderScreen';

// Requirements „Referenzraum-Eingabe" und „Nächstgelegenen freien Raum
// ermitteln" mit den Ergänzungen des Changes `naechster-freier-raum`. Gemockt
// ist nur der HTTP-Client; Abfragen und Berechnung laufen echt.

// Die Sperre selbst prüft `RaumsucheZugang.test.tsx`; hier ist die Person berechtigt.
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signed-in', istFb4Angehoerig: true }),
}));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));
jest.mock('@/state/useOnlineStatus', () => ({ useOnlineStatus: () => true }));

let mockRaeume: RaumStatus[];
let mockKuratiert: Raum[];
let mockLaufwege: Laufweg[];
let mockLaufwegeFehler: boolean;
const mockGet = jest.fn(async (pfad: string) => {
  const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
  if (pfad === '/raeume/uebersicht') {
    return ok({ raeume: mockRaeume, standAlter: { abgerufenAm: new Date().toISOString(), quelleErreichbar: true } });
  }
  if (pfad === '/raeume') return ok(mockKuratiert);
  if (pfad === '/raeume/laufwege') {
    if (mockLaufwegeFehler) return { response: { ok: false, status: 503 } };
    return ok(mockLaufwege);
  }
  throw new Error(`unerwarteter Abruf: ${pfad}`);
});

jest.mock('@/net/geschuetzt', () => ({
  geschuetzteApi: { GET: (pfad: string) => mockGet(pfad) },
}));

const frei = (roomId: string, besetztMeldungen = 0): RaumStatus => ({ roomId, zustand: 'frei', besetztMeldungen });
const kuratiert = (roomId: string): Raum => ({ roomId, groesse: 'klein', ekeyZugaenglich: false, schliesszeit: null });

let client: QueryClient;

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  registriereSchreibvorgaenge(client, SCHREIBVORGAENGE);
  mockRaeume = [frei('A.1.01'), frei('B.1.01'), frei('X.9.99')];
  mockKuratiert = [kuratiert('A.1.01'), kuratiert('B.1.01'), kuratiert('X.9.99')];
  mockLaufwege = [
    { vonRoomId: 'C.E.44', nachRoomId: 'TREPPE.C', gewicht: 1 },
    { vonRoomId: 'TREPPE.C', nachRoomId: 'B.1.01', gewicht: 1 },
    { vonRoomId: 'C.E.44', nachRoomId: 'A.1.01', gewicht: 5 },
  ];
  mockLaufwegeFehler = false;
});
afterEach(() => {
  cleanup();
  client.clear();
});

async function renderScreen() {
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <RoomFinderScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await screen.findByText('A.1.01');
}

function sucheAb(eingabe: string) {
  fireEvent.changeText(screen.getByLabelText('Referenzraum, vor dem du stehst'), eingabe);
  fireEvent.press(screen.getByRole('button', { name: 'In der Nähe suchen' }));
}

const kennungen = () => screen.queryAllByText(/^[A-Z]\.\d\.\d\d$/).map((k) => k.props.children);
const abrufeLaufwege = () => mockGet.mock.calls.filter(([p]) => p === '/raeume/laufwege').length;

describe('Referenzraum-Eingabe', () => {
  it('Referenzraum eingeben: er wird Ausgangspunkt der Nähe-Suche', async () => {
    await renderScreen();
    sucheAb(' c.e.44 ');
    expect(await screen.findByText('Nach Fußweg ab C.E.44')).toBeTruthy();
  });

  it('ohne Eingabe lässt sich nicht suchen', async () => {
    await renderScreen();
    expect(screen.getByRole('button', { name: 'In der Nähe suchen' }).props.accessibilityState.disabled).toBe(true);
  });
});

describe('Nächstgelegenen freien Raum ermitteln', () => {
  it('Nächstgelegener freier Raum: oben, gekennzeichnet, mit Fußweg', async () => {
    await renderScreen();
    expect(kennungen()).toEqual(['A.1.01', 'B.1.01', 'X.9.99']);

    sucheAb('C.E.44');
    expect(await screen.findByText('ca. 2 Min. Fußweg')).toBeTruthy();
    expect(kennungen()).toEqual(['B.1.01', 'A.1.01']);
    expect(screen.getAllByText('★ Nächstgelegen')).toHaveLength(1);
    expect(screen.getByText('ca. 5 Min. Fußweg')).toBeTruthy();
  });

  it('belegter näherer Raum erscheint nicht', async () => {
    mockRaeume = [frei('A.1.01'), { roomId: 'B.1.01', zustand: 'belegt', besetztMeldungen: 0 }];
    await renderScreen();
    sucheAb('C.E.44');
    expect(await screen.findByText('ca. 5 Min. Fußweg')).toBeTruthy();
    expect(screen.queryByText('B.1.01')).toBeNull();
  });

  it('Referenzraum selbst frei: als solcher benannt', async () => {
    mockRaeume = [frei('A.1.01'), frei('B.1.01')];
    await renderScreen();
    sucheAb('B.1.01');
    expect(await screen.findByText('Dein Referenzraum')).toBeTruthy();
  });

  it('Referenzraum ohne erfasste Laufwege-Daten: Hinweis und Angebot der allgemeinen Suche', async () => {
    await renderScreen();
    sucheAb('Q.0.00');
    expect(await screen.findByText('Keine Nähe-Suche ab Q.0.00 möglich')).toBeTruthy();
    expect(screen.queryByText('A.1.01')).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Alle freien Räume anzeigen' }));
    expect(kennungen()).toEqual(['A.1.01', 'B.1.01', 'X.9.99']);
  });
});

describe('Nähe-Suche nach Fußweg ordnen', () => {
  it('Näherer Raum als besetzt gemeldet: bleibt oben und trägt den Hinweis', async () => {
    mockRaeume = [frei('A.1.01'), frei('B.1.01', 2)];
    await renderScreen();
    sucheAb('C.E.44');
    await screen.findByText('★ Nächstgelegen');
    expect(kennungen()).toEqual(['B.1.01', 'A.1.01']);
    expect(screen.getByText('⚑ 2× als besetzt gemeldet (letzte 90 Minuten)')).toBeTruthy();
  });
});

describe('Rückfall auf die allgemeine Suche in der Nähe-Suche', () => {
  it('Kein freier Raum erreichbar: Hinweis und allgemeine Suche', async () => {
    mockRaeume = [frei('X.9.99')];
    mockKuratiert = [kuratiert('X.9.99')];
    render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <RoomFinderScreen />
        </ThemeProvider>
      </QueryClientProvider>,
    );
    await screen.findByText('X.9.99');
    sucheAb('C.E.44');
    expect(await screen.findByText('Kein naher freier Raum gefunden')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Alle freien Räume anzeigen' }));
    expect(screen.getByText('X.9.99')).toBeTruthy();
  });

  it('Freie Räume ohne erfassten Fußweg: Anzahl genannt, allgemeine Suche angeboten', async () => {
    await renderScreen();
    sucheAb('C.E.44');
    expect(
      await screen.findByText('1 weiterer freier Raum ohne erfassten Laufweg wird hier nicht gezeigt.'),
    ).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Alle freien Räume anzeigen' }));
    expect(screen.getByText('X.9.99')).toBeTruthy();
  });
});

describe('Referenzraum entfernen', () => {
  it('Zur allgemeinen Suche zurück: alle freien Räume ohne Fußweg-Angabe', async () => {
    await renderScreen();
    sucheAb('C.E.44');
    await screen.findByText('★ Nächstgelegen');
    fireEvent.press(screen.getByRole('button', { name: 'Referenzraum entfernen' }));
    expect(kennungen()).toEqual(['A.1.01', 'B.1.01', 'X.9.99']);
    expect(screen.queryByText(/Min\. Fußweg/)).toBeNull();
  });
});

describe('Laufwege über das eigene Backend beziehen', () => {
  it('erst mit gesetztem Referenzraum, vorgehalten wie die Stammdaten', async () => {
    await renderScreen();
    expect(abrufeLaufwege()).toBe(0);

    sucheAb('C.E.44');
    await screen.findByText('★ Nächstgelegen');
    fireEvent.press(screen.getByRole('button', { name: 'Referenzraum entfernen' }));
    sucheAb('C.E.44');
    await screen.findByText('★ Nächstgelegen');
    expect(abrufeLaufwege()).toBe(1);

    const abfrage = client.getQueryCache().find({ queryKey: ['laufwege'] })!;
    expect(abfrage.observers[0]!.options.staleTime).toBe(staleTime('stammdaten'));
  });

  it('Laufwege nicht abrufbar: Fehler mit Wiederholen, allgemeine Suche bleibt erreichbar', async () => {
    mockLaufwegeFehler = true;
    await renderScreen();
    sucheAb('C.E.44');
    const wiederholen = await screen.findByRole('button', { name: 'Erneut versuchen' });

    mockLaufwegeFehler = false;
    fireEvent.press(wiederholen);
    expect(await screen.findByText('★ Nächstgelegen')).toBeTruthy();

    // zweiter Durchgang: aus dem Fehler zurück zur allgemeinen Suche
    client.removeQueries({ queryKey: ['laufwege'] });
    fireEvent.press(screen.getByRole('button', { name: 'Referenzraum entfernen' }));
    mockLaufwegeFehler = true;
    sucheAb('C.E.44');
    await screen.findByRole('button', { name: 'Erneut versuchen' });
    fireEvent.press(screen.getByRole('button', { name: 'Referenzraum entfernen' }));
    expect(kennungen()).toEqual(['A.1.01', 'B.1.01', 'X.9.99']);
  });
});
