import { writeJson } from '@/storage/kv';
import { ladeSpeiseplanGerichte } from './api';
import { fuehreLieblingsgerichtAbgleichAus, richteAbgleichFuerBestandEin } from './registerBackgroundTask';

const mockRegistriere = jest.fn(async () => {});
jest.mock('expo-background-fetch', () => ({
  BackgroundFetchResult: {},
  registerTaskAsync: () => mockRegistriere(),
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn(), isTaskRegisteredAsync: async () => false }));
jest.mock('./api', () => ({
  ladeMensen: jest.fn(async () => []),
  ladeSpeiseplanGerichte: jest.fn(async () => []),
}));
let mockFavoriten = ['bolognese'];
jest.mock('./eigeneBewertungen', () => ({ readFavorites: async () => mockFavoriten }));
jest.mock('./selection', () => ({ readSelection: async () => ['Mensa'] }));
let mockErlaubt = true;
const mockAnfragen = jest.fn(async () => false);
jest.mock('./notifications', () => ({
  benachrichtigungErlaubt: async () => mockErlaubt,
  benachrichtigungBerechtigungAnfragen: () => mockAnfragen(),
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

describe('Abschaltbare Lieblingsgericht-Benachrichtigung', () => {
  it('gleicht bei ausgeschaltetem Schalter gar nicht erst ab', async () => {
    jest.mocked(ladeSpeiseplanGerichte).mockClear();
    await writeJson('favoriteDishNotification', 'aus');

    await expect(fuehreLieblingsgerichtAbgleichAus(new Date(2026, 8, 7, 9))).resolves.toBe(0);

    expect(ladeSpeiseplanGerichte).not.toHaveBeenCalled();
    await writeJson('favoriteDishNotification', 'an');
  });
});

describe('Lieblingsgericht aus Höchstbewertung', () => {
  beforeEach(() => {
    mockRegistriere.mockClear();
    mockAnfragen.mockClear();
    mockErlaubt = true;
    mockFavoriten = ['bolognese'];
  });

  it('meldet den Weckruf auch für Höchstbewertungen von einem anderen Gerät an', async () => {
    await expect(richteAbgleichFuerBestandEin({ fragen: false })).resolves.toBe(true);
    expect(mockRegistriere).toHaveBeenCalledTimes(1);
  });

  it('fragt nur auf ausdrückliches Einschalten nach der Berechtigung', async () => {
    mockErlaubt = false;
    await expect(richteAbgleichFuerBestandEin({ fragen: false })).resolves.toBe(false);
    expect(mockAnfragen).not.toHaveBeenCalled();
    await expect(richteAbgleichFuerBestandEin({ fragen: true })).resolves.toBe(false);
    expect(mockAnfragen).toHaveBeenCalledTimes(1);
    expect(mockRegistriere).not.toHaveBeenCalled();
  });

  it('fragt ohne Lieblingsgericht nichts ab', async () => {
    mockErlaubt = false;
    mockFavoriten = [];
    await expect(richteAbgleichFuerBestandEin({ fragen: true })).resolves.toBe(true);
    expect(mockAnfragen).not.toHaveBeenCalled();
  });
});
