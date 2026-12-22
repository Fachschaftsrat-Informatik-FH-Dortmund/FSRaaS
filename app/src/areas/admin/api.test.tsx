import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';

import { useMeldungsentwurf, type Meldungsentwurf } from './api';

const mockClient = { use: jest.fn(), GET: jest.fn(), PUT: jest.fn(), POST: jest.fn(), DELETE: jest.fn() };
jest.mock('@/net/client', () => ({ backendClient: () => mockClient }));
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'signed-out', getAccessToken: jest.fn() }),
}));

const stand = (over: Partial<Meldungsentwurf> = {}) =>
  ({ id: 'a', titel: 'T', text: 'x', zustand: 'entwurf', etag: '"e1"', ...over }) as Meldungsentwurf;
const ok = (data: unknown) => ({ data, response: { status: 200 } });
const kaputt = { error: {}, response: { status: 500 } };

function hook() {
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  return renderHook(() => useMeldungsentwurf(null), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  }).result;
}

beforeEach(() => jest.resetAllMocks());

describe('Meldungsredaktion für FSR-News', () => {
  it('reicht den gespeicherten Stand weiter, bevor das Veröffentlichen scheitert', async () => {
    mockClient.POST.mockResolvedValue(ok(stand()));
    mockClient.PUT.mockResolvedValue(kaputt);
    const gespeichert = jest.fn();

    await expect(hook().current.veroeffentlichen(null, { titel: 'T', text: 'x' }, gespeichert)).rejects.toThrow();

    expect(gespeichert).toHaveBeenCalledWith(stand());
  });

  it('ändert eine veröffentlichte Meldung in einem Schritt, weil das Speichern sie schon sichtbar macht', async () => {
    const neu = stand({ zustand: 'veroeffentlicht', text: 'neu', etag: '"e2"' });
    mockClient.PUT.mockResolvedValueOnce(ok(neu)).mockResolvedValue(kaputt);

    const ergebnis = await hook().current.veroeffentlichen(stand({ zustand: 'veroeffentlicht' }), {
      titel: 'T',
      text: 'neu',
    });

    expect(ergebnis).toEqual(neu);
    expect(mockClient.PUT).toHaveBeenCalledTimes(1);
  });
});
