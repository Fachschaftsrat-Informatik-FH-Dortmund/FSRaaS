import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react-native';

import { AuthProvider } from '@/auth/AuthProvider';
import { ThemeProvider } from '@/theme';
import { PruefungenScreen } from './PruefungenScreen';

jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/oidc', () => ({ isConfigured: () => true }));
jest.mock('@/auth/tokenStore', () => ({ loadSession: () => Promise.resolve(null) }));

let client: QueryClient;
afterEach(() => {
  cleanup();
  client.clear();
  jest.restoreAllMocks();
});

describe('Prüfungsauswahl nur nach Anmeldung', () => {
  it('Prüfungsauswahl ohne Anmeldung: Grund und Anmeldeweg, kein Abruf', async () => {
    const abrufe = jest.spyOn(global, 'fetch');
    client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <AuthProvider>
            <PruefungenScreen />
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    );
    await act(async () => {});

    expect(screen.getByText(/nur für FB4-Angehörige/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Anmelden' })).toBeTruthy();
    expect(abrufe).not.toHaveBeenCalled();
  });
});
