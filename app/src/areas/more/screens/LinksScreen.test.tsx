import { RefreshControl, Linking } from 'react-native';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { api } from '@/net/client';
import { gruppiereLinks } from '../links';
import { LinksScreen } from './LinksScreen';

jest.mock('@/net/client', () => ({
  api: { GET: jest.fn() },
  unwrap: (antwort: { data: unknown }) => antwort.data,
}));

const get = api.GET as unknown as jest.Mock;
const liefere = (links: unknown[]) => get.mockResolvedValue({ data: { links } });

function zeige() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  render(
    <QueryClientProvider client={client}>
      <LinksScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  get.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe('Ferngepflegte Liste externer Links und Downloads', () => {
  it('gliedert nach Gruppe, sortiert nach Reihenfolge und stellt Einträge ohne Gruppe ans Ende', () => {
    const gruppen = gruppiereLinks([
      { bezeichnung: 'lose', url: 'https://a', reihenfolge: 1 },
      { bezeichnung: 'zwei', url: 'https://b', gruppe: 'Studium', reihenfolge: 30 },
      { bezeichnung: 'eins', url: 'https://c', gruppe: 'Studium', reihenfolge: 20 },
      { bezeichnung: 'drei', url: 'https://d', gruppe: 'Fachschaft', reihenfolge: 40 },
    ]);
    expect(gruppen.map((g) => [g.gruppe, g.links.map((l) => l.bezeichnung)])).toEqual([
      ['Studium', ['eins', 'zwei']],
      ['Fachschaft', ['drei']],
      ['', ['lose']],
    ]);
  });

  it('öffnet eine https-Adresse', async () => {
    const oeffnen = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    liefere([{ bezeichnung: 'Wiki', url: 'https://wiki.example' }]);
    zeige();

    fireEvent.press(await screen.findByRole('link', { name: 'Wiki' }));

    expect(oeffnen).toHaveBeenCalledWith('https://wiki.example');
  });

  it('zeigt eine Adresse ohne https, öffnet sie nicht und protokolliert sie', async () => {
    const oeffnen = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    liefere([{ bezeichnung: 'Alt', url: 'http://alt.example' }]);
    zeige();

    fireEvent.press(await screen.findByText('Alt'));

    expect(screen.getByText('http://alt.example')).toBeTruthy();
    expect(oeffnen).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('[links]'));
  });

  it('meldet einen Fehler beim Öffnen sichtbar', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('kein Browser'));
    liefere([{ bezeichnung: 'Wiki', url: 'https://wiki.example' }]);
    zeige();

    fireEvent.press(await screen.findByRole('link', { name: 'Wiki' }));

    expect(await screen.findByText('„Wiki“ ließ sich nicht öffnen.')).toBeTruthy();
  });

  it('zeigt einen Leerzustand mit Handlungsweg, wenn keine Links gepflegt sind', async () => {
    liefere([]);
    zeige();

    expect(await screen.findByText('Noch keine Links')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Aktualisieren' })).toBeTruthy();
  });

  it('gibt ohne Backend und ohne Ausgangsbestand nicht „keine Links" aus', async () => {
    get.mockRejectedValue(new TypeError('Network request failed'));
    zeige();

    await waitFor(() => expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeTruthy());
    expect(screen.queryByText('Noch keine Links')).toBeNull();
  });
});

describe('Manuelle Aktualisierungsgeste für abrufbare entfernte Daten', () => {
  it('ruft die Links durch Ziehen und über die Aktion neu ab', async () => {
    liefere([{ bezeichnung: 'Wiki', url: 'https://wiki.example' }]);
    zeige();
    await screen.findByRole('link', { name: 'Wiki' });

    get.mockClear();
    fireEvent(screen.UNSAFE_getByType(RefreshControl), 'refresh');
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    fireEvent.press(screen.getByRole('button', { name: 'Aktualisieren' }));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });
});
