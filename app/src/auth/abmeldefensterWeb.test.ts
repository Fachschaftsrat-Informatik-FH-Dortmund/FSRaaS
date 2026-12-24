/** @jest-environment jsdom */
// Die Web-Fassung von expo-web-browser und expo-auth-session bleiben echt, ersetzt
// sind nur das Fenster selbst und die Discovery.
import { webcrypto } from 'node:crypto';
import { TextEncoder as NodeTextEncoder } from 'node:util';

interface Fenster {
  url: string;
  closed: boolean;
  close: () => void;
  focus: () => void;
}

jest.mock('@/config', () => ({
  config: { authIssuer: 'https://anmeldung.test/application/o/fb4-app/', authClientId: 'fb4-app' },
}));
jest.mock('expo-web-browser', () => {
  const { default: web } = jest.requireActual('expo-web-browser/build/ExpoWebBrowser.web');
  return {
    maybeCompleteAuthSession: () => web.maybeCompleteAuthSession({}),
    openAuthSessionAsync: web.openAuthSessionAsync,
    dismissAuthSession: web.dismissAuthSession,
  };
});
jest.mock('expo-auth-session', () => ({
  ...jest.requireActual<typeof import('expo-auth-session')>('expo-auth-session'),
  fetchDiscoveryAsync: async () => ({
    authorizationEndpoint: 'https://anmeldung.test/application/o/authorize/',
    endSessionEndpoint: 'https://anmeldung.test/application/o/fb4-app/end-session/',
  }),
  AuthRequest: jest.fn(() => ({
    promptAsync: () =>
      jest
        .requireMock<typeof import('expo-web-browser')>('expo-web-browser')
        .openAuthSessionAsync('https://anmeldung.test/application/o/authorize/?state=pruefwert', 'http://localhost/'),
  })),
}));

const warte = () => new Promise((fertig) => setTimeout(fertig, 50));

describe('INT-012 — Anmelden bei noch offenem Abmeldefenster', () => {
  const fenster: Fenster[] = [];
  let oidc: typeof import('./oidc');

  beforeAll(() => {
    Object.defineProperty(window, 'crypto', { configurable: true, value: webcrypto });
    globalThis.TextEncoder ??= NodeTextEncoder as typeof globalThis.TextEncoder;
    window.open = ((url: string) => {
      const neu: Fenster = { url, closed: false, close: () => { neu.closed = true; }, focus: () => {} };
      fenster.push(neu);
      return neu;
    }) as unknown as typeof window.open;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('react-native') as typeof import('react-native')).Platform.OS = 'web';
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    oidc = require('./oidc') as typeof import('./oidc');
  });

  it('schließt das Abmeldefenster und öffnet die Anmeldung', async () => {
    const abmeldung = oidc.endSession('merkmal');
    await warte();
    expect(fenster.map((f) => new URL(f.url).pathname)).toEqual(['/application/o/fb4-app/end-session/']);

    const anmeldung = oidc.signInInteractive().catch((e: Error) => e);
    await warte();
    expect(fenster.map((f) => [new URL(f.url).pathname, f.closed])).toEqual([
      ['/application/o/fb4-app/end-session/', true],
      ['/application/o/authorize/', false],
    ]);
    // Die Abmeldung gilt als beendet, wer auf sie wartet, bleibt nicht hängen.
    await abmeldung;

    fenster[1]!.closed = true;
    await expect(anmeldung).resolves.toMatchObject({ message: oidc.ANMELDUNG_ABGEBROCHEN });
  });
});
