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
