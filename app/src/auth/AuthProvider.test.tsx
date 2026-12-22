import { Text } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react-native';

import * as oidc from './oidc';
import * as tokenStore from './tokenStore';
import { AuthProvider, useAuth } from './AuthProvider';

jest.mock('./oidc', () => ({
  isConfigured: jest.fn(() => true),
  signInInteractive: jest.fn(),
  refreshTokens: jest.fn(),
  endSession: jest.fn(() => Promise.resolve()),
}));
jest.mock('./tokenStore', () => ({
  loadSession: jest.fn(() => Promise.resolve(null)),
  saveSession: jest.fn(() => Promise.resolve()),
  clearSession: jest.fn(() => Promise.resolve()),
}));

const mOidc = oidc as jest.Mocked<typeof oidc>;
const mStore = tokenStore as jest.Mocked<typeof tokenStore>;

let auth: ReturnType<typeof useAuth>;
function Probe() {
  auth = useAuth();
  return <Text>{auth.status}</Text>;
}

async function mount() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  );
  await act(async () => {});
}

beforeEach(() => {
  jest.clearAllMocks();
  mOidc.isConfigured.mockReturnValue(true);
  mStore.loadSession.mockResolvedValue(null);
});

describe('SEC-F-040 Anmeldung ausschließlich über den Redirect-Fluss', () => {
  it('startet die Anmeldung über den Systembrowser und legt die Sitzung ab', async () => {
    mOidc.signInInteractive.mockResolvedValue({ accessToken: 'neu', refreshToken: 'r', idToken: undefined, expiresIn: 300 });
    await mount();
    expect(screen.getByText('signed-out')).toBeTruthy();

    await act(async () => {
      await auth.signIn();
    });

    expect(mOidc.signInInteractive).toHaveBeenCalled();
    expect(mStore.saveSession).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'neu' }));
    expect(auth.status).toBe('signed-in');
  });
});

describe('IDENT-F-140 Abmeldung löst eine serverseitige Abmeldung aus', () => {
  it('entfernt das lokale Merkmal und ruft die RP-Initiated-Logout-Funktion', async () => {
    mStore.loadSession.mockResolvedValue({ accessToken: 'a', idToken: 'id-token', expiresAt: Date.now() + 1_000_000 });
    await mount();
    expect(auth.status).toBe('signed-in');

    await act(async () => {
      await auth.signOut();
    });

    expect(mStore.clearSession).toHaveBeenCalled();
    expect(mOidc.endSession).toHaveBeenCalledWith('id-token');
    expect(auth.status).toBe('signed-out');
  });
});

describe('IDENT-N-030 Zugriffstoken wird vor Ablauf über das Refresh-Token erneuert', () => {
  it('erneuert das Token, wenn es fast abgelaufen ist', async () => {
    mStore.loadSession.mockResolvedValue({ accessToken: 'alt', refreshToken: 'r', expiresAt: Date.now() + 1_000 });
    mOidc.refreshTokens.mockResolvedValue({ accessToken: 'frisch', refreshToken: 'r2', idToken: undefined, expiresIn: 300 });
    await mount();

    let token: string | null = null;
    await act(async () => {
      token = await auth.getAccessToken();
    });

    expect(mOidc.refreshTokens).toHaveBeenCalledWith('r');
    expect(token).toBe('frisch');
  });

  it('gibt ein noch gültiges Token unverändert zurück', async () => {
    mStore.loadSession.mockResolvedValue({ accessToken: 'gueltig', refreshToken: 'r', expiresAt: Date.now() + 1_000_000 });
    await mount();

    let token: string | null = null;
    await act(async () => {
      token = await auth.getAccessToken();
    });

    expect(mOidc.refreshTokens).not.toHaveBeenCalled();
    expect(token).toBe('gueltig');
  });
});

describe('Anmeldung nicht eingerichtet', () => {
  it('meldet den Status unavailable, wenn kein Issuer konfiguriert ist (SEC-F-050)', async () => {
    mOidc.isConfigured.mockReturnValue(false);
    await mount();
    expect(auth.status).toBe('unavailable');
  });
});

const faellig = () => ({ accessToken: 'alt', refreshToken: 'r', expiresAt: Date.now() + 1_000 });
const erneuert = { accessToken: 'frisch', refreshToken: 'r2', idToken: undefined, expiresIn: 300 };

describe('Kurzlebige Zugriffstoken mit Refresh-Erneuerung', () => {
  it.each([
    ['ohne Netz', new TypeError('Network request failed'), 'offline'],
    ['Zeitüberschreitung', Object.assign(new Error('x'), { name: 'AbortError' }), 'timeout'],
    ['5xx mit HTML-Seite', new SyntaxError('Unexpected token <'), 'server'],
    ['Fehlerantwort des Anbieters', Object.assign(new Error('x'), { code: 'temporarily_unavailable' }), 'server'],
  ])('behält die Sitzung bei vorübergehendem Fehler: %s', async (_name, ursache, kind) => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mStore.loadSession.mockResolvedValue(faellig());
    mOidc.refreshTokens.mockRejectedValue(ursache);
    await mount();

    let fehler: unknown;
    await act(async () => {
      await auth.getAccessToken().catch((e) => (fehler = e));
    });

    expect(fehler).toMatchObject({ name: 'AppError', kind, retryable: true });
    expect(auth.status).toBe('signed-in');
    expect(mStore.clearSession).not.toHaveBeenCalled();
  });

  it('meldet ab, wenn der Anbieter das Refresh-Token ablehnt (invalid_grant)', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mStore.loadSession.mockResolvedValue(faellig());
    mOidc.refreshTokens.mockRejectedValue(Object.assign(new Error('x'), { code: 'invalid_grant' }));
    await mount();

    let token: string | null = 'x';
    await act(async () => {
      token = await auth.getAccessToken();
    });

    expect(token).toBeNull();
    expect(auth.status).toBe('signed-out');
    expect(mStore.clearSession).toHaveBeenCalled();
  });

  it('verwendet nach der Erneuerung auch in derselben Funktionsinstanz die neue Sitzung', async () => {
    mStore.loadSession.mockResolvedValue(faellig());
    mOidc.refreshTokens.mockResolvedValue(erneuert);
    await mount();
    const holen = auth.getAccessToken;

    const tokens: (string | null)[] = [];
    await act(async () => {
      tokens.push(await holen());
      tokens.push(await holen());
    });

    expect(tokens).toEqual(['frisch', 'frisch']);
    expect(mOidc.refreshTokens).toHaveBeenCalledTimes(1);
  });
});

describe('Serverseitige Abmeldung beim Identitätsanbieter', () => {
  it('eine laufende Erneuerung stellt die Sitzung nach dem Abmelden nicht wieder her', async () => {
    mStore.loadSession.mockResolvedValue(faellig());
    let liefern!: (t: typeof erneuert) => void;
    mOidc.refreshTokens.mockReturnValue(new Promise((r) => (liefern = r)));
    await mount();

    let token: string | null = 'x';
    await act(async () => {
      const laufend = auth.getAccessToken();
      await auth.signOut();
      liefern(erneuert);
      token = await laufend;
    });

    expect(token).toBeNull();
    expect(auth.status).toBe('signed-out');
    expect(mStore.saveSession).not.toHaveBeenCalled();
  });
});
