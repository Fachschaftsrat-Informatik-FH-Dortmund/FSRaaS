import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { act, cleanup, render, waitFor } from '@testing-library/react-native';

import { geschuetzteApi } from '@/net/geschuetzt';
import { queryPersister } from '@/state/queryClient';
import { readJson, writeJson } from '@/storage/kv';
import * as oidc from './oidc';
import type { StoredSession } from './session';
import * as tokenStore from './tokenStore';
import { AuthProvider, useAuth } from './AuthProvider';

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

const idToken = (groups: string[]) => `h.${Buffer.from(JSON.stringify({ groups })).toString('base64')}.s`;
const sitzung = (over: Partial<StoredSession> = {}) => ({
  accessToken: 'token',
  idToken: idToken(['FB4-Studierende']),
  refreshToken: 'r',
  expiresAt: Date.now() + 3_600_000,
  ...over,
});

let auth: ReturnType<typeof useAuth>;
function Probe() {
  auth = useAuth();
  return null;
}

let client: QueryClient;
let abrufe: jest.SpyInstance;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mStore.loadSession.mockResolvedValue(sitzung());
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  abrufe = jest.spyOn(global, 'fetch').mockImplementation(
    async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }),
  );
});
afterEach(() => {
  cleanup();
  client.clear();
  jest.restoreAllMocks();
});

async function mount() {
  const ansicht = render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  );
  await act(async () => {});
  return ansicht;
}

const GESCHUETZT = [
  ['raumuebersicht', 'jetzt'],
  ['raeume'],
  ['raumbelegung', 'A.E.01', '2026-12-22'],
  ['laufwege'],
  ['pruefungsbestand', 'aktuell'],
  ['pruefungsplanStand'],
];
const TERMINE = ['stundenplanTermine', 'INPBPI', '*'];

function fuelle() {
  for (const key of [...GESCHUETZT, TERMINE]) client.setQueryData(key, ['x']);
}
const vorhanden = () => GESCHUETZT.filter((key) => client.getQueryData(key) !== undefined);

describe('Berechtigung „FB4-Angehörige" aus dem Identitätsanbieter', () => {
  it('steht mit der Gruppe im AuthValue, ohne die Verwaltung zu öffnen', async () => {
    await mount();
    expect(auth.istFb4Angehoerig).toBe(true);
    expect(auth.roles).toEqual([]);
  });

  it('Eigenes Konto ohne Gruppe: angemeldet, aber nicht berechtigt', async () => {
    mStore.loadSession.mockResolvedValue(sitzung({ idToken: idToken([]) }));
    await mount();
    expect(auth.status).toBe('signed-in');
    expect(auth.istFb4Angehoerig).toBe(false);
  });
});

describe('Zugriff auf Stundenplan- und Raumdaten nur für Berechtigte', () => {
  it('wartet beim Start auf die Sitzung, statt „nicht angemeldet" zu melden', async () => {
    let geladen = (_s: StoredSession) => {};
    mStore.loadSession.mockReturnValue(new Promise((resolve) => {
      geladen = resolve;
    }));
    await mount();
    expect(auth.status).toBe('loading');

    const abruf = geschuetzteApi.GET('/raeume');
    await act(async () => {});
    expect(abrufe).not.toHaveBeenCalled();

    await act(async () => {
      geladen(sitzung());
      await abruf;
    });
    expect((abrufe.mock.calls[0]![0] as Request).headers.get('authorization')).toBe('Bearer token');
  });

  it('sendet nach dem Aushängen nichts mehr', async () => {
    const ansicht = await mount();
    ansicht.unmount();
    await expect(geschuetzteApi.GET('/raeume')).rejects.toMatchObject({ kind: 'auth' });
    expect(abrufe).not.toHaveBeenCalled();
  });
});

describe('Raumsuche nur nach Anmeldung', () => {
  it('Abmelden: verwirft Raum- und Prüfungsplandaten, Plan und Termine bleiben', async () => {
    await writeJson('scheduleEntries', [{ id: 'mein-termin' }]);
    await mount();
    fuelle();

    await act(async () => {
      await auth.signOut();
    });

    expect(vorhanden()).toEqual([]);
    expect(client.getQueryData(TERMINE)).toEqual(['x']);
    expect(await readJson('scheduleEntries', null)).toEqual([{ id: 'mein-termin' }]);
  });

  it('verwirft sie auch beim endgültigen Ablauf der Sitzung (invalid_grant)', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mStore.loadSession.mockResolvedValue(sitzung({ expiresAt: 0 }));
    mOidc.refreshTokens.mockRejectedValue(Object.assign(new Error('abgelehnt'), { code: 'invalid_grant' }));
    await mount();
    fuelle();

    await act(async () => {
      await auth.getAccessToken();
    });

    expect(auth.status).toBe('signed-out');
    expect(vorhanden()).toEqual([]);
  });

  it('eine laufende Abfrage lagert die Daten nach dem Abmelden nicht wieder ein', async () => {
    await mount();
    let antworte = (_wert: string[]) => {};
    const laufend = client
      .fetchQuery({
        queryKey: ['raumuebersicht', 'jetzt'],
        queryFn: () => new Promise<string[]>((resolve) => {
          antworte = resolve;
        }),
      })
      .catch(() => 'abgebrochen');

    await act(async () => {
      await auth.signOut();
      antworte(['spät']);
      await laufend;
    });

    expect(client.getQueryData(['raumuebersicht', 'jetzt'])).toBeUndefined();
  });

  it('entfernt die Daten auch aus dem abgelegten Zwischenspeicher', async () => {
    render(
      <PersistQueryClientProvider client={client} persistOptions={{ persister: queryPersister }}>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </PersistQueryClientProvider>,
    );
    await act(async () => {});
    const abgelegt = async () => (await AsyncStorage.getItem('fb4:query-cache')) ?? '';

    act(() => fuelle());
    await waitFor(async () => expect(await abgelegt()).toContain('raumbelegung'), { timeout: 4000 });

    await act(async () => {
      await auth.signOut();
    });

    await waitFor(async () => expect(await abgelegt()).not.toContain('raumbelegung'), { timeout: 4000 });
    expect(await abgelegt()).toContain('stundenplanTermine');
  });
});
