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
  it('Gericht öffnen und bewerten', async () => {
    meldeAn();
    const { geschrieben } = await starteApp({
      ...ANTWORTEN,
      'POST /bewertungen': {
        id: '11111111-1111-4111-8111-111111111111', gerichtSchluessel: 'linseneintopf', stufe: 2,
        abgegebenAm: new Date().toISOString(),
      },
    });
    await tippe('Zustimmen');
    await tippe(/^Mensaplan/);
    await tippe('Mensen auswählen');
    await tippeText('Hauptmensa');
    await tippe('Fertig');
    await tippeText('Linseneintopf');
    await erscheint('Deine Bewertung');
    await tippe(/^gut/, 'radio');
    await waitFor(() =>
      expect(geschrieben).toEqual([
        { weg: 'POST /bewertungen', daten: expect.objectContaining({ gerichtSchluessel: 'linseneintopf', stufe: 2 }) },
      ]),
    );
  });
});
