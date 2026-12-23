// Prüft die Adressen, die tatsächlich abgerufen werden: expo-auth-session bleibt echt,
// ersetzt sind nur Anmeldefenster, Rücksprungadresse und `fetch`.
import { refreshTokens, signInInteractive } from './oidc';

jest.mock('@/config', () => ({
  config: { authIssuer: 'https://anmeldung.test/application/o/fb4-app/', authClientId: 'fb4-app' },
}));

jest.mock('expo-auth-session', () => ({
  ...jest.requireActual<typeof import('expo-auth-session')>('expo-auth-session'),
  makeRedirectUri: () => 'fb4://auth',
  AuthRequest: jest.fn(() => ({
    codeVerifier: 'pruefwert',
    promptAsync: async () => ({ type: 'success', params: { code: 'code' } }),
  })),
}));

const DISCOVERY = 'https://anmeldung.test/application/o/fb4-app/.well-known/openid-configuration';
const TOKEN = 'https://anmeldung.test/application/o/token/';

describe('INT-012 — Authentik (Identitätsanbieter): tatsächlich abgerufene Adressen', () => {
  const abrufe: string[] = [];

  beforeEach(() => {
    abrufe.length = 0;
    // Wie Authentik: Nur die exakten Pfade gibt es, alles andere ist 404 ohne JSON.
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (ziel) => {
      const url = new URL(String(ziel));
      const adresse = url.origin + url.pathname;
      abrufe.push(adresse);
      const antworten: Record<string, object> = {
        [DISCOVERY]: { authorization_endpoint: 'https://anmeldung.test/application/o/authorize/', token_endpoint: TOKEN },
        [TOKEN]: { access_token: 'zugriff', refresh_token: 'erneuerung', token_type: 'Bearer', expires_in: 600 },
      };
      const antwort = antworten[adresse];
      return {
        headers: { get: () => (antwort ? 'application/json' : 'text/html') },
        json: async () => {
          if (!antwort) throw new SyntaxError('kein JSON');
          return antwort;
        },
        text: async () => '',
      } as unknown as Response;
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it('löst den Anmeldecode am Token-Endpunkt mit Schrägstrich ein', async () => {
    await expect(signInInteractive()).resolves.toMatchObject({ accessToken: 'zugriff', refreshToken: 'erneuerung' });
    expect(abrufe).toEqual([DISCOVERY, TOKEN]);
  });

  it('erneuert das Zugriffstoken über denselben Endpunkt', async () => {
    await expect(refreshTokens('alt')).resolves.toMatchObject({ accessToken: 'zugriff' });
    expect(abrufe).toEqual([DISCOVERY, TOKEN]);
  });
});
