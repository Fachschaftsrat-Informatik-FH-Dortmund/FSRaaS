import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { letzteUebertragung, uebertrage, ladeZielkalender, UnvollstaendigeUebertragung } from './geraeteKalender';
import type { Kalenderereignis } from './kalenderEreignisse';

jest.mock('expo-calendar', () => require('./testing/fakeKalender'));
const { __eintraege, __stand, __zuruecksetzen } =
  jest.requireMock<typeof import('./testing/fakeKalender')>('expo-calendar');

const ziel = { id: 'k2', name: 'Uni', konto: undefined };
const jetzt = new Date('2027-03-01T10:00:00Z');

function ereignis(titel: string, over: Partial<Kalenderereignis> = {}): Kalenderereignis {
  return {
    titel,
    ort: 'A.2.02',
    notizen: undefined,
    beginn: new Date('2027-03-17T09:00:00Z'),
    ende: new Date('2027-03-17T10:30:00Z'),
    zeitzone: 'Europe/Berlin',
    wochen: 3,
    ...over,
  };
}

const titel = () => [...__eintraege.values()].map((e) => e.daten.title).sort();

beforeEach(async () => {
  __zuruecksetzen();
  await AsyncStorage.clear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('Kalenderexport in Gerätekalender', () => {
  it('bietet nur beschreibbare Kalender an', async () => {
    expect((await ladeZielkalender()).map((k) => k.name)).toEqual(['Privat', 'Uni']);
  });

  it('legt Serien und einmalige Einträge im gewählten Kalender an', async () => {
    await uebertrage(ziel, [ereignis('A'), ereignis('B', { wochen: 1, ort: undefined })], { ersetzen: true, jetzt });
    const [a, b] = [...__eintraege.values()];
    expect(a).toMatchObject({
      kalenderId: 'k2',
      daten: {
        title: 'A',
        location: 'A.2.02',
        timeZone: 'Europe/Berlin',
        recurrenceRule: { frequency: 'weekly', interval: 1, occurrence: 3 },
      },
    });
    expect(b!.daten).not.toHaveProperty('recurrenceRule');
    expect(b!.daten).not.toHaveProperty('location');
  });

  describe('unter Android', () => {
    beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));
    afterEach(() => jest.restoreAllMocks());

    it('begrenzt eine Serie erst nach dem Anlegen', async () => {
      await uebertrage(ziel, [ereignis('A')], { ersetzen: true, jetzt });
      expect([...__eintraege.values()][0]!.daten.recurrenceRule).toMatchObject({ occurrence: 3 });
    });

    it('nimmt eine Serie ohne Ende zurück, wenn das Begrenzen scheitert', async () => {
      __stand.aendernScheitert = true;
      await expect(uebertrage(ziel, [ereignis('A')], { ersetzen: true, jetzt })).rejects.toMatchObject({ reste: 0 });
      expect(__eintraege.size).toBe(0);
    });
  });

  it('ersetzt die vorherige Übertragung samt ganzer Serien', async () => {
    await uebertrage(ziel, [ereignis('A'), ereignis('B')], { ersetzen: true, jetzt });
    expect(await uebertrage(ziel, [ereignis('C')], { ersetzen: true, jetzt })).toEqual({ nichtErsetzt: 0 });
    expect(titel()).toEqual(['C']);
    expect((await letzteUebertragung())!.ereignisse).toHaveLength(1);
  });

  it('lässt die vorherige Übertragung stehen, wenn Ersetzen abgewählt ist', async () => {
    await uebertrage(ziel, [ereignis('A')], { ersetzen: true, jetzt });
    await uebertrage(ziel, [ereignis('B')], { ersetzen: false, jetzt });
    expect(titel()).toEqual(['A', 'B']);
  });

  it.each([
    ['title', 'Mein Titel'],
    ['location', 'Zuhause'],
    ['startDate', new Date('2027-03-17T11:00:00Z')],
  ])('entfernt keinen Eintrag, dessen %s geändert ist', async (feld, wert) => {
    await uebertrage(ziel, [ereignis('A')], { ersetzen: true, jetzt });
    [...__eintraege.values()][0]!.daten[feld] = wert;
    expect(await uebertrage(ziel, [ereignis('B')], { ersetzen: true, jetzt })).toEqual({ nichtErsetzt: 1 });
    expect(__eintraege.size).toBe(2);
  });

  it('zählt einen nicht wiedergefundenen Eintrag und überträgt trotzdem', async () => {
    await uebertrage(ziel, [ereignis('A')], { ersetzen: true, jetzt });
    __eintraege.clear();
    expect(await uebertrage(ziel, [ereignis('B')], { ersetzen: true, jetzt })).toEqual({ nichtErsetzt: 1 });
    expect(titel()).toEqual(['B']);
  });

  it('versucht einen nicht entfernbaren Eintrag beim nächsten Mal erneut', async () => {
    await uebertrage(ziel, [ereignis('A')], { ersetzen: true, jetzt });
    __stand.loeschenScheitert = true;
    expect(await uebertrage(ziel, [ereignis('B')], { ersetzen: true, jetzt })).toEqual({ nichtErsetzt: 1 });
    __stand.loeschenScheitert = false;
    await uebertrage(ziel, [ereignis('C')], { ersetzen: true, jetzt });
    expect(titel()).toEqual(['C']);
  });

  it('nimmt bei einem Fehler das Angelegte zurück und lässt die vorherige Übertragung stehen', async () => {
    await uebertrage(ziel, [ereignis('A')], { ersetzen: true, jetzt });
    __stand.anlegenScheitertBei = 3;
    await expect(
      uebertrage(ziel, [ereignis('B'), ereignis('C')], { ersetzen: true, jetzt }),
    ).rejects.toMatchObject({ reste: 0 });
    expect(titel()).toEqual(['A']);
    expect((await letzteUebertragung())!.ereignisse.map((e) => e.titel)).toEqual(['A']);
  });

  it('nennt die Zahl der Einträge, die sich nicht zurücknehmen ließen', async () => {
    __stand.anlegenScheitertBei = 2;
    __stand.loeschenScheitert = true;
    const versuch = uebertrage(ziel, [ereignis('A'), ereignis('B')], { ersetzen: true, jetzt });
    await expect(versuch).rejects.toBeInstanceOf(UnvollstaendigeUebertragung);
    await expect(versuch).rejects.toMatchObject({ reste: 1 });
  });

  it('protokolliert einen unlesbaren Stand und überträgt trotzdem', async () => {
    await AsyncStorage.setItem('fb4:kalenderUebertragung', '{"ereignisse":[1]}');
    expect(await letzteUebertragung()).toBeNull();
    expect(console.error).toHaveBeenCalled();
    await uebertrage(ziel, [ereignis('A')], { ersetzen: true, jetzt });
    expect(titel()).toEqual(['A']);
  });
});
