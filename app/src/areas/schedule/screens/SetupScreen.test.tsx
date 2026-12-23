import { useEffect as mockUseEffect } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { AppError } from '@/errors/AppError';
import { ThemeProvider } from '@/theme';
import { SetupScreen } from './SetupScreen';
import { __leseWeiterAktionForTest, __resetWeiterAktionForTest } from '../weiterAktion';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
// `useFocusEffect` (expo-router) verhält sich hier wie `useEffect`: Ohne
// echten Navigations-Stapel gibt es keinen Fokuswechsel zu simulieren — der
// Bildschirm ist beim Rendern schlicht fokussiert.
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => void | (() => void)) => mockUseEffect(effect, [effect]),
}));

let mockBerechtigt = true;
const mockSignIn = jest.fn();
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: mockBerechtigt ? 'signed-in' : 'signed-out',
    istFb4Angehoerig: mockBerechtigt,
    signIn: mockSignIn,
  }),
}));

let mockEinrichtung: any;
const mockEndpunktUmschalten = jest.fn();

jest.mock('../einrichtung', () => ({
  GRUPPENKENNUNG_MUSTER: /^[A-Z][0-9]+$/,
  useEinrichtung: () => ({
    einrichtung: mockEinrichtung,
    loaded: true,
    endpunktUmschalten: mockEndpunktUmschalten,
  }),
}));

let mockStudiengaengeHook: any;
const mockUseStudiengaenge = jest.fn();

// Die Zustandsableitung läuft echt (`quellenZustand.ts`) — gemockt ist nur die
// Abfrage, aus der sie liest.
jest.mock('../api', () => ({
  useStudiengaenge: () => {
    mockUseStudiengaenge();
    const { studiengaengeZustand } = jest.requireActual('../quellenZustand');
    return { ...mockStudiengaengeHook, zustand: studiengaengeZustand(mockStudiengaengeHook.query) };
  },
}));

function qr(data: unknown, over: Partial<Record<string, unknown>> = {}) {
  return {
    data,
    isPending: false,
    isError: false,
    isSuccess: data !== undefined,
    isFetching: false,
    isStale: false,
    error: null,
    dataUpdatedAt: Date.now(),
    refetch: jest.fn(),
    ...over,
  };
}

// Kurzausschnitt des Bestands vom 2026-09-08 — ein Endpunkt je Gruppe genügt,
// die vollständige Zuordnung ist in `endpunkte.test.ts` geprüft.
const STUDIENGAENGE = [
  { name: 'Bachelor Informatik (StgPO 2019), VR Praktische Inf.', sname: 'INPBPI', grades: ['2', '4', '6'], po: '2019' },
  { name: 'Blockwoche 1 (13.04.-17.04.2026)', sname: 'Blockwoche1', grades: ['0'], po: null },
  { name: 'Tutorien', sname: 'TUPB', grades: ['0'], po: null },
];

beforeEach(() => {
  jest.clearAllMocks();
  __resetWeiterAktionForTest();
  mockBerechtigt = true;
  mockEinrichtung = { endpunkte: [], gruppenkennung: null };
  mockStudiengaengeHook = {
    studiengaenge: STUDIENGAENGE,
    standZeitpunkt: null,
    query: qr(STUDIENGAENGE),
  };
});

afterEach(cleanup);

const renderScreen = () =>
  render(
    <ThemeProvider>
      <SetupScreen />
    </ThemeProvider>,
  );

// Der Weiter-Bedienweg sitzt in der Kopfzeile (`_layout.tsx`), also außerhalb
// des Bildschirms. Hier wird geprüft, was der Bildschirm anmeldet; dass das
// Kopfzeilen-Symbol daran hängt, prüft `WeiterZugang.test.tsx`.
const weiterAktion = __leseWeiterAktionForTest;

describe('Auswahl der Endpunkte des Lehrangebots', () => {
  it('Erstmalige Einrichtung: bietet die über INT-001 gelieferten Endpunkte gegliedert an, ohne nach einem Fachsemester zu fragen', () => {
    renderScreen();
    expect(screen.getByText('Bachelor Informatik (StgPO 2019), VR Praktische Inf.')).toBeTruthy();
    expect(screen.getByText('Blockwoche 1 (13.04.-17.04.2026)')).toBeTruthy();
    // „Tutorien" erscheint doppelt: als Gruppenüberschrift und als Endpunktname (TUPB).
    expect(screen.getAllByText('Tutorien')).toHaveLength(2);
    expect(screen.queryByText(/Fachsemester/)).toBeNull();
  });

  it('Mehrere Endpunkte gewählt: schaltet jeden angetippten Endpunkt gleichrangig um', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Bachelor Informatik (StgPO 2019), VR Praktische Inf.'));
    fireEvent.press(screen.getByLabelText('Blockwoche 1 (13.04.-17.04.2026)'));
    fireEvent.press(screen.getByLabelText('Tutorien'));
    expect(mockEndpunktUmschalten).toHaveBeenNthCalledWith(1, 'INPBPI');
    expect(mockEndpunktUmschalten).toHaveBeenNthCalledWith(2, 'Blockwoche1');
    expect(mockEndpunktUmschalten).toHaveBeenNthCalledWith(3, 'TUPB');
  });

  it('Endpunkt wieder abgewählt: schaltet nur den angetippten Endpunkt um, ohne planStore zu berühren', () => {
    mockEinrichtung.endpunkte = ['INPBPI', 'TUPB'];
    renderScreen();
    fireEvent.press(screen.getByLabelText('Tutorien'));
    expect(mockEndpunktUmschalten).toHaveBeenCalledWith('TUPB');
    expect(mockEndpunktUmschalten).toHaveBeenCalledTimes(1);
  });
});

describe('Freitextsuche in der Endpunktauswahl', () => {
  it('Suche nach Kurzname: zeigt nur den passenden Endpunkt, sobald ein Suchtext eingegeben wird', () => {
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Studiengang suchen'), 'INPBPI');
    expect(screen.getByText('Bachelor Informatik (StgPO 2019), VR Praktische Inf.')).toBeTruthy();
    expect(screen.queryByText('Tutorien')).toBeNull();
  });

  it('Beschriftung bei gefülltem Feld: die Beschriftung bleibt sichtbar, wenn bereits Text eingegeben ist', () => {
    renderScreen();
    // Als eigenes Textelement über dem Feld, nicht nur als Platzhalter darin.
    expect(screen.getByText('Studiengang suchen')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Studiengang suchen'), 'INPBPI');
    expect(screen.getByText('Studiengang suchen')).toBeTruthy();
  });
});

describe('Eigener Schritt für die Gruppenkennung nach der Modulauswahl', () => {
  it('Einrichtung ohne Gruppenkennung: die Einrichtung verlangt dort keine Gruppenkennung', () => {
    mockEinrichtung.endpunkte = ['INPBPI'];
    renderScreen();
    expect(screen.queryByLabelText('Gruppenkennung manuell eingeben')).toBeNull();
    expect(screen.queryByLabelText('Matrikelnummer')).toBeNull();
    expect(screen.queryByText(/Gruppenkennung/)).toBeNull();
  });
});

describe('Weiterführender Bedienweg in der Kopfzeile', () => {
  it('Nächster Schritt in der Einrichtung: meldet den Weg mit mindestens einem gewählten Endpunkt freigegeben an', async () => {
    mockEinrichtung.endpunkte = ['INPBPI'];
    renderScreen();
    const aktion = weiterAktion();
    expect(aktion?.freigegeben).toBe(true);
    aktion?.weiter();

    // Das Kopfzeilen-Symbol ist sofort abgemeldet, der Sprung folgt einen Frame
    // später (Change `weiter-bedienweg-absturzschutz`, design.md Entscheidung 2).
    expect(weiterAktion()).toBeNull();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/kurse'));
  });

  it('bleibt zurückgenommen und führt nicht weiter, solange kein Endpunkt gewählt ist', () => {
    mockEinrichtung.endpunkte = [];
    renderScreen();
    const aktion = weiterAktion();
    expect(aktion?.freigegeben).toBe(false);
    aktion?.weiter();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('führt den Weg nicht mehr am Seitenende, sondern allein in der Kopfzeile', () => {
    mockEinrichtung.endpunkte = ['INPBPI'];
    renderScreen();
    expect(screen.queryByLabelText('Weiter zur Kursauswahl')).toBeNull();
  });
});

describe('Letzter Stand des Lehrangebots bei Ausfall', () => {
  const MELDUNG = 'Der Stundenplan-Dienst der Hochschule ist gerade nicht erreichbar.';

  it('Backend nicht erreichbar: zeigt die früher geladene Liste mit Hinweis und Zeitpunkt', () => {
    mockStudiengaengeHook = {
      studiengaenge: STUDIENGAENGE,
      standZeitpunkt: Date.now() - 3 * 86_400_000,
      query: qr(STUDIENGAENGE, { isError: true, isSuccess: false, error: new Error('offline') }),
    };
    renderScreen();
    expect(screen.getByText('Bachelor Informatik (StgPO 2019), VR Praktische Inf.')).toBeTruthy();
    expect(screen.getByText(/du siehst den zuletzt geladenen Stand \(Stand /)).toBeTruthy();
    expect(screen.queryByText(MELDUNG)).toBeNull();
  });

  it('Backend liefert einen älteren Stand: zeigt die Liste mit dem Zeitpunkt dieses Stands', () => {
    mockStudiengaengeHook = {
      studiengaenge: STUDIENGAENGE,
      standZeitpunkt: Date.now() - 5 * 3_600_000,
      query: qr(STUDIENGAENGE),
    };
    renderScreen();
    expect(screen.getByText(/du siehst den zuletzt geladenen Stand \(Stand /)).toBeTruthy();
  });

  it('Kein Stand vorhanden: zeigt die nicht erreichbare Quelle mit Wiederholen statt eines Leerzustands', () => {
    const ausfall = new AppError({ kind: 'server', message: 'x', status: 503, retryable: true });
    mockStudiengaengeHook = {
      studiengaenge: [],
      standZeitpunkt: null,
      query: qr(undefined, { isError: true, isSuccess: false, error: ausfall }),
    };
    renderScreen();
    expect(screen.getByText(MELDUNG)).toBeTruthy();
    expect(screen.queryByText(/keine Studiengänge verfügbar/)).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(mockStudiengaengeHook.query.refetch).toHaveBeenCalled();
  });
});

describe('Einrichtung des Stundenplans nur nach Anmeldung', () => {
  it('Einrichtung ohne Anmeldung: nennt den Grund, bietet die Anmeldung an und ruft nichts ab', () => {
    mockBerechtigt = false;
    mockEinrichtung.endpunkte = ['INPBPI'];
    renderScreen();

    expect(screen.getByText(/nur für FB4-Angehörige/)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Anmelden' }));
    expect(mockSignIn).toHaveBeenCalled();
    expect(mockUseStudiengaenge).not.toHaveBeenCalled();
    expect(screen.queryByText('Tutorien')).toBeNull();
    expect(weiterAktion()).toBeNull();
  });

  it('Ohne eingerichteten Plan: führt ohne Anmeldung zum Anlegen eigener Termine', () => {
    mockBerechtigt = false;
    renderScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Eigenen Termin anlegen' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/termin');
  });
});
