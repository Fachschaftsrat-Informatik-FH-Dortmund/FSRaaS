import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { erscheint, starteApp, tippe } from './testing/app';
import { ANTWORTEN } from './testing/daten';

jest.unmock('expo-router');
// Ohne Anmeldedienst in der Konfiguration bliebe der Stundenplan gesperrt.
jest.mock('@/config', () => {
  const echt = jest.requireActual('@/config');
  return { ...echt, config: { ...echt.config, authIssuer: 'https://auth.example/' } };
});
jest.setTimeout(60_000);

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
});

// Requirement „Durchgespielte Nutzerwege" (Capability `quality-and-testing`)
describe('Durchgespielte Nutzerwege', () => {
  it('Sprache auf Englisch stellen', async () => {
    await starteApp(ANTWORTEN);
    await tippe('Zustimmen');
    await tippe(/^Mehr/);
    await tippe('Einstellungen', 'link');
    await tippe('Englisch', 'radio');
    await erscheint('Appearance');
    await erscheint('Timetable');
  });
});
