import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { AppError } from '@/errors/AppError';
import { ThemeProvider } from '@/theme';
import { StammdatenScreen } from './StammdatenScreen';

const mockMutate = jest.fn();
let mockStammdatenQuery: any;

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signed-in', roles: ['fsr-redaktion'] }),
}));

jest.mock('../api', () => ({
  useAdminApi: () => ({
    stammdaten: mockStammdatenQuery,
    stammdatenSpeichern: { mutateAsync: mockMutate, isPending: false },
  }),
}));

const basis = {
  daten: {
    mensen: [{ id: 'M', name: 'Hauptmensa', standardAuswahl: true, reihenfolge: 10 }],
    raeume: [{ roomId: 'A.E.01', groesse: 'gross', ekeyZugaenglich: true }],
    links: [],
    semestertermine: {},
  },
  etag: '"e1"',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockStammdatenQuery = {
    data: basis,
    isPending: false,
    isError: false,
    isFetching: false,
    isStale: false,
    error: null,
    dataUpdatedAt: Date.now(),
    refetch: jest.fn(),
  };
});

function renderScreen() {
  return render(
    <ThemeProvider>
      <StammdatenScreen />
    </ThemeProvider>,
  );
}

describe('ADMIN-F-180 Mensa-, Raum- und Links-Liste anlegen, ändern, entfernen', () => {
  it('zeigt einen Raum-Abschnitt mit vorhandenen Räumen und Schaltflächen zum Anlegen', () => {
    renderScreen();
    expect(screen.getByText('Räume')).toBeTruthy();
    expect(screen.getByDisplayValue('A.E.01')).toBeTruthy();
    expect(screen.getByText('Raum hinzufügen')).toBeTruthy();
    expect(screen.getByText('Mensa hinzufügen')).toBeTruthy();
  });

  it('fügt beim Tippen auf „Raum hinzufügen" eine weitere Raumzeile hinzu', () => {
    renderScreen();
    const vorher = screen.getAllByLabelText('Raumkennung').length;
    fireEvent.press(screen.getByText('Raum hinzufügen'));
    expect(screen.getAllByLabelText('Raumkennung')).toHaveLength(vorher + 1);
  });
});

describe('ADMIN-F-190 Semestertermine und Ticket-Bildausschnitt ändern', () => {
  it('bietet alle vier Semestertermine und den Ticket-Bildausschnitt an', () => {
    renderScreen();
    expect(screen.getByLabelText('Semesterbeginn (JJJJ-MM-TT)')).toBeTruthy();
    expect(screen.getByLabelText('Nächster Wintersemesterbeginn (JJJJ-MM-TT)')).toBeTruthy();
    expect(screen.getByLabelText('Nächster Sommersemesterbeginn (JJJJ-MM-TT)')).toBeTruthy();
    expect(screen.getByText('Ticket-Bildausschnitt')).toBeTruthy();
    expect(screen.getByLabelText('Rechts')).toBeTruthy();
  });
});

describe('ADMIN-F-200 Speichern gegen zwischenzeitliche Änderung', () => {
  it('meldet bei 412 den nachgeladenen Stand, nicht einen allgemeinen Fehler', async () => {
    mockMutate.mockRejectedValueOnce(
      new AppError({ kind: 'server', message: 'x', status: 412, retryable: false }),
    );
    renderScreen();

    fireEvent.press(screen.getByText('Speichern'));

    expect(await screen.findByText(/neuere Stand wurde geladen/)).toBeTruthy();
  });
});

describe('Gleicher Funktionsumfang in App und Weboberfläche', () => {
  it('zeigt den Erfolg im Bildschirm, bis wieder etwas geändert wird', async () => {
    mockMutate.mockResolvedValueOnce({});
    renderScreen();

    fireEvent.press(screen.getByText('Speichern'));
    expect(await screen.findByText('Gespeichert.')).toBeTruthy();

    fireEvent.changeText(screen.getByDisplayValue('Hauptmensa'), 'Neu');
    expect(screen.queryByText('Gespeichert.')).toBeNull();
  });

  it('zeigt ein ungültiges Datum im Bildschirm', () => {
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Semesterbeginn (JJJJ-MM-TT)'), '1.10.');
    fireEvent.press(screen.getByText('Speichern'));

    expect(screen.getByText(/Format JJJJ-MM-TT ausfüllen/)).toBeTruthy();
    expect(mockMutate).not.toHaveBeenCalled();
  });
});

describe('Pflege der Stammdaten-Listen', () => {
  const dialog = () => screen.getByTestId('confirm-dialog');

  it.each([
    ['Mensa', 0, 'Hauptmensa'],
    ['Raum', 1, 'A.E.01'],
    ['Link', 2, 'Wiki'],
  ])('fragt vor dem Entfernen (%s) mit dem Namen nach', (_art, i, name) => {
    mockStammdatenQuery.data = {
      ...basis,
      daten: { ...basis.daten, links: [{ bezeichnung: 'Wiki', url: 'https://w', reihenfolge: 10 }] },
    };
    renderScreen();

    fireEvent.press(screen.getAllByText('Entfernen')[i]!);
    expect(screen.getByText(new RegExp(`„${name}“ entfernen`))).toBeTruthy();
    expect(screen.getByDisplayValue(name)).toBeTruthy();

    fireEvent.press(screen.getByText('Abbrechen'));
    expect(screen.queryByText('Abbrechen')).toBeNull();
    expect(screen.getByDisplayValue(name)).toBeTruthy();

    fireEvent.press(screen.getAllByText('Entfernen')[i]!);
    fireEvent.press(within(dialog()).getByText('Entfernen'));
    expect(screen.queryByDisplayValue(name)).toBeNull();
  });

  it('entfernt eine neue, leere Zeile ohne Rückfrage', () => {
    renderScreen();
    fireEvent.press(screen.getByText('Raum hinzufügen'));
    fireEvent.press(screen.getAllByText('Entfernen')[2]!);

    expect(screen.getAllByLabelText('Raumkennung')).toHaveLength(1);
    expect(screen.queryByText('Abbrechen')).toBeNull();
  });
});

describe('Pflege der Stammdaten-Listen', () => {
  it.each(['', '1,5'])('Reihenfolge „%s": Eingabe bleibt, Meldung, nichts gespeichert', (eingabe) => {
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Reihenfolge'), eingabe);
    expect(screen.getByLabelText('Reihenfolge').props.value).toBe(eingabe);
    fireEvent.press(screen.getByText('Speichern'));

    expect(screen.getByText(/„Reihenfolge“ braucht eine ganze Zahl/)).toBeTruthy();
    expect(mockMutate).not.toHaveBeenCalled();
  });
});

describe('Ändern von Semesterterminen und Ticket-Bildausschnitt', () => {
  it('lehnt einen geleerten Bildausschnitt-Wert ab, statt 0 zu speichern', () => {
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Rechts'), '');
    expect(screen.getByLabelText('Rechts').props.value).toBe('');
    fireEvent.press(screen.getByText('Speichern'));

    expect(screen.getByText(/„Rechts“ braucht eine ganze Zahl/)).toBeTruthy();
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it('speichert eingegebene Zahlen als Zahlen', async () => {
    mockMutate.mockResolvedValueOnce({});
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Rechts'), '420');
    fireEvent.press(screen.getByText('Speichern'));

    expect(await screen.findByText('Gespeichert.')).toBeTruthy();
    const { daten } = mockMutate.mock.calls[0]![0];
    expect(daten.ticketBildausschnitt).toEqual({ links: 0, oben: 0, rechts: 420, unten: 0 });
    expect(daten.mensen[0].reihenfolge).toBe(10);
  });
});
