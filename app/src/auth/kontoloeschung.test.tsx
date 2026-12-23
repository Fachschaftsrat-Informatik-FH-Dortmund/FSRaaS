import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react-native';

import { AuthProvider, useAuth, type AuthValue } from './AuthProvider';
import * as oidc from './oidc';
import * as tokenStore from './tokenStore';

jest.mock('./oidc', () => ({
  isConfigured: jest.fn(() => true),
  signInInteractive: jest.fn(),
  refreshTokens: jest.fn(),
  endSession: jest.fn(() => Promise.resolve()),
}));
jest.mock('./tokenStore', () => ({
  loadSession: jest.fn(),
  saveSession: jest.fn(() => Promise.resolve()),
  clearSession: jest.fn(() => Promise.resolve()),
}));

const mOidc = oidc as jest.Mocked<typeof oidc>;
const mStore = tokenStore as jest.Mocked<typeof tokenStore>;
const token = (sub: string) => `x.${btoa(JSON.stringify({ sub }))}.x`;
const antwort = (sub: string) => ({ accessToken: token(sub), refreshToken: 'neu', idToken: token(sub), expiresIn: 300 });

let auth: AuthValue;
function Probe() {
  auth = useAuth();
  return null;
}

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mStore.loadSession.mockResolvedValue({
    accessToken: token('a'), idToken: token('a'), refreshToken: 'alt', expiresAt: Date.now() + 1_000_000,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  );
  await act(async () => {});
});
afterEach(() => jest.restoreAllMocks());

async function rufe<T>(aufruf: () => Promise<T>): Promise<T> {
  let ergebnis!: T;
  await act(async () => {
    ergebnis = await aufruf();
  });
  return ergebnis;
}

describe('Kontolöschung beim Identitätsanbieter', () => {
  it('neue Anmeldung mit demselben Konto übernimmt die neue Sitzung', async () => {
    mOidc.signInInteractive.mockResolvedValue(antwort('a'));
    expect(await rufe(() => auth.erneutAnmelden())).toBe(true);
    expect(mOidc.signInInteractive).toHaveBeenCalledWith({ erneut: true });
    expect(mStore.saveSession).toHaveBeenCalledWith(expect.objectContaining({ refreshToken: 'neu' }));
  });

  it('Anmeldung mit einem anderen Konto lässt die bisherige Sitzung unverändert', async () => {
    mOidc.signInInteractive.mockResolvedValue(antwort('b'));
    expect(await rufe(() => auth.erneutAnmelden())).toBe(false);
    expect(mStore.saveSession).not.toHaveBeenCalled();
    expect(auth.kontoId).toBe('a');
  });

  it('prüft die Sitzung beim Anbieter, obwohl das Zugriffstoken noch gilt', async () => {
    mOidc.refreshTokens.mockResolvedValue(antwort('a'));
    expect(await rufe(() => auth.sitzungGilt())).toBe(true);
    expect(mOidc.refreshTokens).toHaveBeenCalledWith('alt');
  });

  it('meldet eine endgültig abgelehnte Sitzung', async () => {
    mOidc.refreshTokens.mockRejectedValue(Object.assign(new Error('weg'), { code: 'invalid_grant' }));
    expect(await rufe(() => auth.sitzungGilt())).toBe(false);
    expect(auth.status).toBe('signed-out');
  });

  it('behauptet bei einem Netzfehler nichts und behält die Sitzung', async () => {
    mOidc.refreshTokens.mockRejectedValue(new TypeError('Network request failed'));
    await expect(rufe(() => auth.sitzungGilt())).rejects.toMatchObject({ retryable: true });
    expect(auth.status).toBe('signed-in');
  });

  it('beendet nach der Löschung die Sitzung auf dem Gerät, ohne den Browser zu öffnen', async () => {
    await rufe(() => auth.verwerfeSitzung());
    expect(auth.status).toBe('signed-out');
    expect(mStore.clearSession).toHaveBeenCalled();
    expect(mOidc.endSession).not.toHaveBeenCalled();
  });
});
