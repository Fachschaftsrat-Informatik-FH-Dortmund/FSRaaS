import { screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { type Antworten, GESTOERT, erscheint, starteApp, tippe, tippeText } from './testing/app';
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
  it('Speiseplan ohne Antwort des Servers: Fehler nennen und erneut laden', async () => {
    const speiseplan = '/mensen/[^/]+/speiseplan/[^/]+';
    const antworten: Antworten = { ...ANTWORTEN, [speiseplan]: GESTOERT };
    await starteApp(antworten);
    await tippe('Zustimmen');
    await tippe(/^Mensaplan/);
    await tippe('Mensen auswählen');
    await tippeText('Hauptmensa');
    await tippe('Fertig');
    await screen.findByRole('button', { name: 'Erneut versuchen' }, { timeout: 20_000 });
    antworten[speiseplan] = ANTWORTEN[speiseplan];
    await tippe('Erneut versuchen');
    await erscheint('Linseneintopf');
  });
});
