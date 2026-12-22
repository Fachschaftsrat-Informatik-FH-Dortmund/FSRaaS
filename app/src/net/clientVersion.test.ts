import { Platform } from 'react-native';

import { api, backendClient, fetchWithTimeout } from './client';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.2.0', extra: {} } },
}));

describe('Protokollierung der Client-Version', () => {
  const original = global.fetch;
  const os = Platform.OS;
  let kopf: (string | null)[];

  beforeEach(() => {
    kopf = [];
    global.fetch = jest.fn(async (input: Request | string, init?: RequestInit) => {
      const headers = typeof input === 'string' ? new Headers(init?.headers) : input.headers;
      kopf.push(headers.get('X-Client-Version'));
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = original;
    Platform.OS = os;
  });

  it.each(['ios', 'android'] as const)('sendet auf %s Plattform, Anzeigeversion und Build', async (plattform) => {
    Platform.OS = plattform;
    await backendClient().GET('/mensen');
    expect(kopf).toEqual([`${plattform}/0.2.0+4`]);
  });

  it('sendet im Web die Version aus der Expo-Konfiguration', async () => {
    Platform.OS = 'web';
    await backendClient().GET('/mensen');
    expect(kopf).toEqual(['web/0.2.0']);
  });

  it('der gemeinsame Client trägt den Kopf', async () => {
    await api.GET('/mensen');
    expect(kopf[0]).toMatch(/^(ios|android)\/0\.2\.0\+4$/);
  });

  it('Fremddienste bekommen den Kopf nicht', async () => {
    await fetchWithTimeout('https://ws.inf.fh-dortmund.de/x');
    expect(kopf).toEqual([null]);
  });
});
