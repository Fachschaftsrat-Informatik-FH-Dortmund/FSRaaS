import { TextInput } from 'react-native';
import { useEffect as mockUseEffect } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { AppError } from '@/errors/AppError';
import { ThemeProvider } from '@/theme';
import { GruppenkennungScreen } from './GruppenkennungScreen';
import { __leseWeiterAktionForTest, __resetWeiterAktionForTest } from '../weiterAktion';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: { module?: string };
// `useFocusEffect` (expo-router) verhält sich hier wie `useEffect`: Ohne
// echten Navigations-Stapel gibt es keinen Fokuswechsel zu simulieren — der
// Bildschirm ist beim Rendern schlicht fokussiert.
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void | (() => void)) => mockUseEffect(effect, [effect]),
}));

let mockEinrichtung: any;
const mockSetGruppenkennung = jest.fn();

jest.mock('../einrichtung', () => ({
  GRUPPENKENNUNG_MUSTER: /^[A-Z][0-9]+$/,
  useEinrichtung: () => ({
    einrichtung: mockEinrichtung,
    loaded: true,
    setGruppenkennung: mockSetGruppenkennung,
  }),
}));

let mockStudiengaengeHook: any;
let mockTermineQuery: any;

jest.mock('../api', () => ({
  useStudiengaenge: () => mockStudiengaengeHook,
  useTermineFuerEndpunkte: () => mockTermineQuery,
}));

const STUDIENGAENGE = [
  { name: 'Bachelor Informatik (StgPO 2019), VR Praktische Inf.', sname: 'INPBPI', grades: ['2', '4', '6'], po: '2019' },
];

/** Rohtermin im Zuschnitt von INT-002, so weit `baueModulliste` ihn braucht. */
function termin(over: Partial<Record<string, unknown>> = {}) {
  return {
    courseId: '46813',
    name: 'Informationssicherheit',
    courseType: 'V',
    grade: '4',
    studentSet: 'A',
    lecturerName: 'Muster',
    roomId: 'B.1.01',
    weekday: 'Tue',
    timeBeginMin: 600,
    timeEndMin: 690,
    gueltigVon: null,
    gueltigBis: null,
    ...over,
  };
}

function termineQueryMit(termine: unknown[]) {
  return {
    termine,
    perEndpunkt: [{ sname: 'INPBPI', name: STUDIENGAENGE[0]!.name, termine }],
    alleGeladen: true,
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: jest.fn(),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  __resetWeiterAktionForTest();
  mockParams = {};
  mockEinrichtung = { endpunkte: ['INPBPI'], gruppenkennung: null };
  mockStudiengaengeHook = {
    studiengaenge: STUDIENGAENGE,
    zustand: {
      data: STUDIENGAENGE,
      isPending: false,
      isError: false,
      isFetching: false,
      isStale: false,
      error: undefined,
      dataUpdatedAt: Date.now(),
      refetch: jest.fn(),
    },
  };
  mockTermineQuery = termineQueryMit([]);
});

afterEach(cleanup);

const renderScreen = () =>
  render(
    <ThemeProvider>
      <GruppenkennungScreen />
    </ThemeProvider>,
  );

// Der Weiter-Bedienweg sitzt in der Kopfzeile (`_layout.tsx`), also außerhalb
// des Bildschirms. Hier wird geprüft, was der Bildschirm anmeldet; dass das
// Kopfzeilen-Symbol daran hängt, prüft `WeiterZugang.test.tsx`.
const weiterAktion = __leseWeiterAktionForTest;

describe('Eingabe der Gruppenkennung von Hand', () => {
  it('Kennung eingeben: schließt den Schritt durch Eingabe der vollständigen Kennung ab, ohne eine Matrikelnummer zu erfragen', () => {
    renderScreen();
    expect(screen.UNSAFE_getAllByType(TextInput).map((n) => n.props.accessibilityLabel)).toEqual([
      'Gruppenkennung manuell eingeben',
    ]);
    expect(screen.queryByText(/Matrikelnummer/)).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Gruppenkennung manuell eingeben'), 'C8');
    expect(mockSetGruppenkennung).toHaveBeenCalledWith('C8');
  });

  it('Kleinschreibung eingegeben: übernimmt "c8" als "C8", ohne die Eingabe zurückzuweisen', () => {
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Gruppenkennung manuell eingeben'), 'c8');
    expect(mockSetGruppenkennung).toHaveBeenCalledWith('C8');
  });

  it('benennt die fehlende Zahl bei einer unvollständigen Eingabe', () => {
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Gruppenkennung manuell eingeben'), 'C');
    expect(screen.getByText(/Unvollständig/)).toBeTruthy();
    expect(mockSetGruppenkennung).not.toHaveBeenCalledWith('C');
  });
});

describe('Gruppenkennung verpflichtend vor dem Planungsmodus', () => {
  it('Weitergehen ohne Kennung: verwehrt den Übergang und benennt die fehlende Angabe', () => {
    renderScreen();
    const aktion = weiterAktion();
    expect(aktion?.freigegeben).toBe(false);

    act(() => aktion?.weiter());

    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.getByText(/Ohne Gruppenkennung geht es nicht weiter/)).toBeTruthy();
  });

  it('führt mit gesetzter Kennung in den Planungsmodus und reicht die gewählten Module weiter', async () => {
    mockEinrichtung.gruppenkennung = 'C8';
    mockParams = { module: '46813|4,46884|2' };
    renderScreen();

    weiterAktion()?.weiter();

    // Das Kopfzeilen-Symbol ist sofort abgemeldet, der Sprung folgt einen Frame
    // später (Change `weiter-bedienweg-absturzschutz`, design.md Entscheidung 2).
    expect(weiterAktion()).toBeNull();
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: '/planung',
        params: { module: '46813|4,46884|2' },
      }),
    );
  });

  it('Kennung ersetzen statt entfernen: bietet keinen Bedienweg zum ersatzlosen Entfernen', () => {
    mockEinrichtung.gruppenkennung = 'C8';
    renderScreen();
    expect(screen.queryByLabelText('Entfernen')).toBeNull();
    expect(screen.queryByText('Entfernen')).toBeNull();
  });

  it('Kennung ersetzen statt entfernen: ein leer geräumtes Feld lässt den gespeicherten Stand stehen', () => {
    mockEinrichtung.gruppenkennung = 'C8';
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Gruppenkennung manuell eingeben'), '');
    expect(mockSetGruppenkennung).not.toHaveBeenCalled();
  });
});

describe('Rückmeldung während der Eingabe der Gruppenkennung', () => {
  it('Eingabe ohne Treffer: meldet „0 von N Terminen" als gültiges Ergebnis, kein Fehler', () => {
    mockEinrichtung.gruppenkennung = 'Z9';
    mockParams = { module: '46813|4' };
    mockTermineQuery = termineQueryMit([
      termin({ studentSet: 'A' }),
      termin({ studentSet: 'B', courseType: 'Ü' }),
    ]);
    renderScreen();
    expect(screen.getByText('0 von 2 Terminen betreffen dich')).toBeTruthy();
  });

  it('Nicht gewählte Module zählen nicht mit: die Rückmeldung bezieht sich allein auf die gewählten Module', () => {
    mockEinrichtung.gruppenkennung = 'A1';
    mockParams = { module: '46813|4' };
    mockTermineQuery = termineQueryMit([
      termin({ studentSet: 'A' }),
      termin({ studentSet: 'B', courseType: 'Ü' }),
      // Ein Termin eines nicht gewählten Moduls — zählt weder eingeschlossen
      // noch zur Gesamtzahl.
      termin({ courseId: '46884', name: 'Servicemanagement', studentSet: 'A', grade: '2' }),
    ]);
    renderScreen();
    expect(screen.getByText('1 von 2 Terminen betreffen dich')).toBeTruthy();
  });

  it('lässt die Rückmeldung entfallen, wenn keine Module mitgegeben wurden', () => {
    mockEinrichtung.gruppenkennung = 'A1';
    mockParams = {};
    mockTermineQuery = termineQueryMit([termin({ studentSet: 'A' })]);
    renderScreen();
    expect(screen.queryByText(/Terminen betreffen dich/)).toBeNull();
  });
});

describe('Fehlerzustand bei nicht abrufbarem Bestand des Lehrangebots', () => {
  it('Gruppenkennung ohne Terminbestand: keine Trefferzahl, Fehlerzustand mit Wiederholen, Eingabe bleibt möglich', () => {
    mockParams = { module: 'mathe' };
    mockEinrichtung = { endpunkte: ['INPBPI'], gruppenkennung: 'C8' };
    mockStudiengaengeHook = {
      studiengaenge: [],
      zustand: {
        ...mockStudiengaengeHook.zustand,
        data: undefined,
        isError: true,
        error: new AppError({ kind: 'server', message: 'error.fbws', retryable: true }),
      },
    };
    renderScreen();
    expect(screen.getByText('Der Stundenplan-Dienst der Hochschule ist gerade nicht erreichbar.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeTruthy();
    expect(screen.queryByText(/von 0/)).toBeNull();
    expect(screen.getByLabelText('Gruppenkennung manuell eingeben')).toBeTruthy();
  });
});

describe('Einrichtung des Stundenplans nur nach Anmeldung', () => {
  it('bleibt ohne Anmeldung und ohne Terminbestand nutzbar, ohne Trefferzahl, Ladeanzeige und Fehler', () => {
    mockParams = { module: '46813|4' };
    mockEinrichtung.gruppenkennung = 'C8';
    mockTermineQuery = { ...termineQueryMit([]), alleGeladen: false };
    renderScreen();

    expect(screen.getByLabelText('Gruppenkennung manuell eingeben')).toBeTruthy();
    expect(screen.queryByText(/Terminen betreffen dich/)).toBeNull();
    expect(screen.queryByText('Wird geladen …')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull();
  });
});
