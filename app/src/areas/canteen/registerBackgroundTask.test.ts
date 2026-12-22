import { ladeSpeiseplanGerichte } from './api';
import { fuehreLieblingsgerichtAbgleichAus } from './registerBackgroundTask';

jest.mock('expo-background-fetch', () => ({ BackgroundFetchResult: {} }));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('./api', () => ({
  ladeMensen: jest.fn(async () => []),
  ladeSpeiseplanGerichte: jest.fn(async () => []),
}));
jest.mock('./favorites', () => ({ readFavorites: async () => [{ schluessel: 'bolognese' }] }));
jest.mock('./selection', () => ({ readSelection: async () => ['Mensa'] }));
jest.mock('./notifications', () => ({
  benachrichtigungErlaubt: async () => true,
  zeigeLieblingsgerichtHinweis: jest.fn(),
}));

describe('Lokale Benachrichtigung bei Lieblingsgericht im Tagesplan', () => {
  it('gleicht kurz nach Mitternacht den Plan des lokalen Tages ab, nicht den des UTC-Tages', async () => {
    const jetzt = new Date(2026, 8, 7, 0, 30);
    // Östlich von Greenwich liegt dieser Zeitpunkt in UTC noch am Vortag; unabhängig
    // von der Zeitzone des Testrechners nachgestellt.
    jetzt.toISOString = () => '2026-09-06T22:30:00.000Z';

    await fuehreLieblingsgerichtAbgleichAus(jetzt);

    expect(ladeSpeiseplanGerichte).toHaveBeenCalledWith('Mensa', '2026-09-07');
  });
});
