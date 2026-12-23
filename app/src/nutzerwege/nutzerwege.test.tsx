import { act, fireEvent, screen } from '@testing-library/react-native';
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
  it('erster Start: zustimmen und alle Bereiche ohne Anmeldung öffnen', async () => {
    const { unbekannt } = await starteApp(ANTWORTEN);
    await erscheint('Datenschutz');
    await tippe('Zustimmen');
    await tippe('Verstanden');
    await erscheint('Noch kein Stundenplan');
    await tippe(/^Mensaplan/);
    await erscheint('Noch keine Mensa gewählt');
    await tippe(/^News/);
    await erscheint('Keine aktuellen Meldungen');
    await tippe(/^Raumsuche/);
    await erscheint(/[Aa]nmeld/);
    await tippe(/^Mehr/);
    await erscheint('Semesterticket');
    expect(unbekannt).toEqual([]);
  });

  it('Stundenplan einrichten: Studiengang, Modul, Gruppe, sichern', async () => {
    meldeAn();
    await starteApp(ANTWORTEN);
    await tippe('Zustimmen');
    await tippe('Einrichtung öffnen');
    await tippe('Beispielstudiengang Informatik', 'checkbox');
    await tippe('Weiter zum nächsten Schritt');
    await tippe(/Programmieren/, 'checkbox');
    await tippe('Weiter zum nächsten Schritt');
    await act(async () => {
      fireEvent.changeText(await screen.findByLabelText('Gruppenkennung manuell eingeben'), 'C3');
    });
    await erscheint('2 von 2 Terminen betreffen dich');
    await tippe('Weiter zum nächsten Schritt');
    await tippe(/^Planung sichern/);
    await tippe(/^Montag/, 'tab');
    await erscheint(/Programmieren/);
  });

  it('Mensa wählen und den Speiseplan sehen', async () => {
    await starteApp(ANTWORTEN);
    await tippe('Zustimmen');
    await tippe(/^Mensaplan/);
    await tippe('Mensen auswählen');
    await tippeText('Hauptmensa');
    await tippe('Fertig');
    await erscheint('Linseneintopf');
  });
});
