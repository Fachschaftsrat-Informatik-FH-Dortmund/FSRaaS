import { waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { erscheint, meldeAn, starteApp, tippe, tippeText } from './testing/app';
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
  it('freien Raum finden, öffnen und als besetzt melden', async () => {
    meldeAn();
    const { geschrieben } = await starteApp({
      ...ANTWORTEN,
      'POST /raeume/[^/]+/besetzt-meldungen': {
        meldungId: '22222222-2222-4222-8222-222222222222', gueltigBis: new Date(Date.now() + 5_400_000).toISOString(),
      },
    });
    await tippe('Zustimmen');
    await tippe(/^Raumsuche/);
    await tippeText('Z.0.01');
    await erscheint('Z.0.01 heute');
    await tippe('Als besetzt melden');
    await waitFor(() => expect(geschrieben.map((g) => g.weg)).toEqual(['POST /raeume/Z.0.01/besetzt-meldungen']));
  });
});
