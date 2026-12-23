import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';

import { config } from '@/config';
import { oeffneKontoLoeschseite, redirectUri, signInInteractive } from './oidc';

jest.mock('@/config', () => ({
  config: { authIssuer: 'https://anmeldung.test/application/o/fb4-app/', authClientId: 'fb4-app' },
}));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn(), openAuthSessionAsync: jest.fn() }));
jest.mock('expo-auth-session', () => ({
  makeRedirectUri: () => 'fb4://auth',
  Prompt: { Login: 'login' },
  fetchDiscoveryAsync: jest.fn(async () => ({})),
  AuthRequest: jest.fn(() => ({ promptAsync: async () => ({ type: 'cancel' }) })),
}));

const oeffnen = WebBrowser.openAuthSessionAsync as jest.Mock;
const Anfrage = AuthSession.AuthRequest as unknown as jest.Mock;

describe('INT-012 — Authentik (Identitätsanbieter): Adressen der Anmeldung', () => {
  it('fragt die Discovery ohne doppelten Schrägstrich ab', async () => {
    await signInInteractive().catch(() => {});
    expect(AuthSession.fetchDiscoveryAsync).toHaveBeenLastCalledWith('https://anmeldung.test/application/o/fb4-app');
  });

  it('springt in der nativen App über das App-Schema zurück', () => {
    expect(redirectUri).toBe('fb4://auth');
  });

  it('springt im Web auf die ausgelieferte Verwaltungsoberfläche zurück', () => {
    const vorherLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
    const vorherBasis = process.env.EXPO_BASE_URL;
    Object.defineProperty(globalThis, 'location', { configurable: true, value: { origin: 'https://verwaltung.test' } });
    process.env.EXPO_BASE_URL = '/admin';
    try {
      jest.isolateModules(() => {
        jest.doMock('react-native', () => ({ Platform: { OS: 'web' } }));
        const web = jest.requireActual<typeof import('./oidc')>('./oidc');
        expect(web.redirectUri).toBe('https://verwaltung.test/admin/');
      });
    } finally {
      jest.dontMock('react-native');
      if (vorherBasis === undefined) delete process.env.EXPO_BASE_URL;
      else process.env.EXPO_BASE_URL = vorherBasis;
      if (vorherLocation) Object.defineProperty(globalThis, 'location', vorherLocation);
      else Reflect.deleteProperty(globalThis, 'location');
    }
  });
});

describe('INT-012 — Löschseite für das eigene Konto', () => {
  it('öffnet die Löschseite auf der Instanz, gegen die die App anmeldet', async () => {
    oeffnen.mockResolvedValue({ type: 'cancel' });
    await oeffneKontoLoeschseite();
    expect(oeffnen).toHaveBeenCalledWith('https://anmeldung.test/if/flow/fb4-konto-loeschen/', redirectUri);
    expect(config.authIssuer).toContain('https://anmeldung.test/');
  });

  it.each([
    [{ type: 'success', url: 'fb4://auth?konto=geloescht' }, true],
    [{ type: 'success', url: 'fb4://auth?konto=geloescht#' }, true],
    [{ type: 'success', url: 'fb4://auth' }, false],
    [{ type: 'success', url: 'fb4://auth?code=konto' }, false],
    [{ type: 'cancel' }, false],
    [{ type: 'dismiss' }, false],
  ])('wertet nur die Rückleitung nach der Löschung als Nachweis: %j', async (ergebnis, erwartet) => {
    oeffnen.mockResolvedValue(ergebnis);
    expect(await oeffneKontoLoeschseite()).toBe(erwartet);
  });

  it('verlangt die neue Anmeldung nur auf Wunsch', async () => {
    await signInInteractive({ erneut: true }).catch(() => {});
    expect(Anfrage).toHaveBeenLastCalledWith(expect.objectContaining({ prompt: 'login' }));
    await signInInteractive().catch(() => {});
    expect(Anfrage.mock.lastCall[0]).not.toHaveProperty('prompt');
  });
});
