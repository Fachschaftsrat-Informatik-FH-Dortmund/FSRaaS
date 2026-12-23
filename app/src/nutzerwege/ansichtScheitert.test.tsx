import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { erscheint, starteApp, tippe, tippeText } from './testing/app';
import { ANTWORTEN } from './testing/daten';

jest.unmock('expo-router');
// Ohne Anmeldedienst in der Konfiguration bliebe der Stundenplan gesperrt.
jest.mock('@/config', () => {
  const echt = jest.requireActual('@/config');
  return { ...echt, config: { ...echt.config, authIssuer: 'https://auth.example/' } };
});
let kaputt = true;
jest.mock('@/areas/news/screens/NewsDetailScreen', () => {
  const echt = jest.requireActual('@/areas/news/screens/NewsDetailScreen');
  const React = jest.requireActual('react');
  function NewsDetailScreen() {
    if (mockKaputt()) throw new Error('Ansicht scheitert');
    return React.createElement(echt.NewsDetailScreen);
  }
  return { ...echt, NewsDetailScreen };
});
const mockKaputt = () => kaputt;
jest.setTimeout(60_000);

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
});

// Requirement „Durchgespielte Nutzerwege" (Capability `quality-and-testing`)
describe('Durchgespielte Nutzerwege', () => {
  it('Ansicht scheitert beim Öffnen: Hinweis, übrige Bereiche und neuer Versuch', async () => {
    await starteApp({
      ...ANTWORTEN,
      '/meldungen': {
        meldungen: [{
          id: '33333333-3333-4333-8333-333333333333', titel: 'Erstsemesterfrühstück', text: 'Montag um neun im Foyer.',
          veroeffentlichtAm: new Date().toISOString(), klassifizierung: 'allgemein',
        }],
        zurueckgezogen: [], naechsterCursor: null, standAlter: null,
      },
    });
    await tippe('Zustimmen');
    await tippe(/^News/);
    await tippeText('Erstsemesterfrühstück');
    await erscheint('Diese Ansicht lässt sich nicht anzeigen');
    await tippe(/^Mehr/);
    await erscheint('Semesterticket');
    await tippe(/^News/);
    kaputt = false;
    await tippe('Erneut versuchen');
    await erscheint(/Montag um neun im Foyer/);
  });
});
