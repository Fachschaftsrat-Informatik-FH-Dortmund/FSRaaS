import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';

import * as oidc from '@/auth/oidc';
import * as tokenStore from '@/auth/tokenStore';
import { AuthProvider } from '@/auth/AuthProvider';
import { AppError } from '@/errors/AppError';
import { SCHREIBVORGAENGE } from '@/state/schreibvorgaenge';
import { registriereSchreibvorgaenge } from '@/state/schreibwarteschlange';
import { ThemeProvider } from '@/theme';
import { RoomDayScreen } from './RoomDayScreen';
import { RoomFinderScreen } from './RoomFinderScreen';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ roomId: 'C.E.44' }),
}));
jest.mock('@/state/useOnlineStatus', () => ({ useOnlineStatus: () => true }));
jest.mock('@/auth/oidc', () => ({
  isConfigured: jest.fn(() => true),
  signInInteractive: jest.fn(),
  refreshTokens: jest.fn(),
  endSession: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/auth/tokenStore', () => ({
  loadSession: jest.fn(),
  saveSession: jest.fn(() => Promise.resolve()),
  clearSession: jest.fn(() => Promise.resolve()),
}));

const mOidc = oidc as jest.Mocked<typeof oidc>;
const mStore = tokenStore as jest.Mocked<typeof tokenStore>;

const idToken = (groups: string[]) => `h.${Buffer.from(JSON.stringify({ groups })).toString('base64')}.s`;

let client: QueryClient;
let abrufe: jest.SpyInstance;
const pfade = () => abrufe.mock.calls.map((c) => new URL((c[0] as Request).url).pathname);

beforeEach(() => {
  jest.clearAllMocks();
  mOidc.isConfigured.mockReturnValue(true);
  mStore.loadSession.mockResolvedValue(null);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  registriereSchreibvorgaenge(client, SCHREIBVORGAENGE);
  const standAlter = { abgerufenAm: new Date().toISOString(), quelleErreichbar: true };
  abrufe = jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
    const pfad = new URL((input as Request).url).pathname;
    const daten = pfad.endsWith('/uebersicht') ? { raeume: [], standAlter }
      : pfad.endsWith('/belegung') ? { termine: [], standAlter }
        : [];
    return new Response(JSON.stringify(daten), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
});
afterEach(() => {
  cleanup();
  client.clear();
  jest.restoreAllMocks();
});

async function zeige(bildschirm: React.ReactNode) {
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <AuthProvider>{bildschirm}</AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await act(async () => {});
}

const HINWEIS = /Stundenplan- und Raumdaten gibt es nur für FB4-Angehörige/;

describe('Raumsuche nur nach Anmeldung', () => {
  it.each([
    ['der Einstieg', <RoomFinderScreen key="e" />],
    ['die Tagesbelegung per Deep Link', <RoomDayScreen key="t" />],
  ])('Nicht angemeldet: %s nennt den Grund und ruft nichts ab', async (_name, bildschirm) => {
    await zeige(bildschirm);

    expect(screen.getByText(HINWEIS)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Anmelden' })).toBeTruthy();
    expect(abrufe).not.toHaveBeenCalled();
  });

  it('Nach der Anmeldung: dieselbe Ansicht mit Inhalt, Raumliste aus /raeume', async () => {
    mOidc.signInInteractive.mockResolvedValue({ accessToken: 'neu', idToken: idToken(['FB4-Studierende']), expiresIn: 3600 });
    await zeige(<RoomFinderScreen />);

    fireEvent.press(screen.getByRole('button', { name: 'Anmelden' }));
    await act(async () => {});

    expect(screen.queryByText(HINWEIS)).toBeNull();
    expect(screen.getByLabelText('Referenzraum, vor dem du stehst')).toBeTruthy();
    expect(pfade()).toEqual(expect.arrayContaining(['/v1/raeume/uebersicht', '/v1/raeume']));
    expect(pfade()).not.toContain('/v1/stammdaten');
  });

  it('zeigt eine abgebrochene Anmeldung sichtbar an', async () => {
    mOidc.signInInteractive.mockRejectedValue(
      new AppError({ kind: 'auth', message: 'admin.signInCancelled', retryable: true }),
    );
    await zeige(<RoomFinderScreen />);

    fireEvent.press(screen.getByRole('button', { name: 'Anmelden' }));
    await act(async () => {});

    expect(screen.getByText('Anmeldung abgebrochen.')).toBeTruthy();
    expect(abrufe).not.toHaveBeenCalled();
  });

  it('Konto ohne Berechtigung: erklärt das und bietet Abmelden statt Anmelden', async () => {
    mStore.loadSession.mockResolvedValue({ accessToken: 'a', idToken: idToken([]), expiresAt: Date.now() + 3_600_000 });
    await zeige(<RoomFinderScreen />);

    expect(screen.getByText(/FB4-Angehörigen vorbehalten/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Anmelden' })).toBeNull();
    expect(abrufe).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole('button', { name: 'Abmelden' }));
    await act(async () => {});
    expect(screen.getByText(HINWEIS)).toBeTruthy();
  });

  it('nennt eine nicht eingerichtete Anmeldung', async () => {
    mOidc.isConfigured.mockReturnValue(false);
    await zeige(<RoomFinderScreen />);

    expect(screen.getByText('Anmeldung nicht eingerichtet')).toBeTruthy();
    expect(abrufe).not.toHaveBeenCalled();
  });
});
