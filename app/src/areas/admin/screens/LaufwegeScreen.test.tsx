import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { AppError } from '@/errors/AppError';
import { ThemeProvider } from '@/theme';
import { LaufwegeScreen } from './LaufwegeScreen';

const mockMutate = jest.fn();
let mockWege: any;

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signed-in', roles: ['fsr-redaktion'] }),
}));

jest.mock('../api', () => ({
  useAdminApi: () => ({
    laufwege: mockWege,
    laufwegeSpeichern: { mutateAsync: mockMutate, isPending: false },
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockWege = {
    data: { wege: [{ vonRoomId: 'A.E.01', nachRoomId: 'A.E.02', gewicht: 2 }], etag: '"e1"' },
    isPending: false,
    isError: false,
    isFetching: false,
    isStale: false,
    error: null,
    dataUpdatedAt: Date.now(),
    refetch: jest.fn(),
  };
});

const zeige = () =>
  render(
    <ThemeProvider>
      <LaufwegeScreen />
    </ThemeProvider>,
  );

describe('Pflege von Laufwege-Einträgen', () => {
  it('fragt vor dem Entfernen mit beiden Raumkennungen nach', () => {
    zeige();

    fireEvent.press(screen.getByText('Entfernen'));
    expect(screen.getByText(/„A\.E\.01 → A\.E\.02“ entfernen/)).toBeTruthy();
    expect(screen.getByDisplayValue('A.E.01')).toBeTruthy();

    fireEvent.press(within(screen.getByTestId('confirm-dialog')).getByText('Entfernen'));
    expect(screen.queryByDisplayValue('A.E.01')).toBeNull();
  });

  it('entfernt eine neue, leere Zeile ohne Rückfrage', () => {
    zeige();
    fireEvent.press(screen.getByText('Zeile hinzufügen'));
    fireEvent.press(screen.getAllByText('Entfernen')[1]!);

    expect(screen.getAllByLabelText('Von Raum')).toHaveLength(1);
    expect(screen.queryByText('Abbrechen')).toBeNull();
  });

  it('speichert nicht, solange einer Zeile eine Raumkennung fehlt', () => {
    zeige();
    fireEvent.changeText(screen.getByDisplayValue('A.E.02'), '');
    fireEvent.press(screen.getByText('Speichern'));

    expect(mockMutate).not.toHaveBeenCalled();
    expect(screen.getByText(/fehlt eine Raumkennung/)).toBeTruthy();
    expect(screen.getByDisplayValue('A.E.01')).toBeTruthy();
  });
});

describe('Gleicher Funktionsumfang in App und Weboberfläche', () => {
  it('zeigt einen abgelehnten Selbstbezug im Bildschirm', async () => {
    mockMutate.mockRejectedValueOnce(
      new AppError({ kind: 'server', message: 'x', code: 'laufweg_selbstbezug', status: 400, retryable: false }),
    );
    zeige();

    fireEvent.press(screen.getByText('Speichern'));

    expect(await screen.findByText(/nicht auf dieselbe Raumkennung/)).toBeTruthy();
  });
});
