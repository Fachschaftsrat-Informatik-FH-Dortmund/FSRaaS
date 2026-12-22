import type { Laufweg } from './api';
import type { FreierRaum } from './freieRaeume';
import { fussweg, nachFussweg } from './laufwege';

const weg = (vonRoomId: string, nachRoomId: string, gewicht: number): Laufweg => ({ vonRoomId, nachRoomId, gewicht });

const frei = (roomId: string, besetztMeldungen = 0): FreierRaum => ({
  roomId,
  groesse: 'mittel',
  ekeyZugaenglich: false,
  freiBis: null,
  freiBisSchliesszeit: false,
  besetztMeldungen,
});

describe('Fußweg als kürzester Weg im Laufwege-Graphen', () => {
  it('Weg über einen Zwischenpunkt: Summe beider Gewichte', () => {
    const wege = [weg('C.E.40', 'TREPPE.C', 1.5), weg('TREPPE.C', 'C.1.30', 2)];
    expect(fussweg(wege, 'C.E.40')?.get('C.1.30')).toBe(3.5);
  });

  it('Eintrag in Gegenrichtung gilt ebenso; zwei Richtungen: das kleinere Gewicht', () => {
    expect(fussweg([weg('B', 'A', 2)], 'A')?.get('B')).toBe(2);
    expect(fussweg([weg('A', 'B', 5), weg('B', 'A', 3)], 'A')?.get('B')).toBe(3);
  });

  it('Kürzerer Umweg schlägt den unmittelbar erfassten Laufweg', () => {
    const wege = [weg('A', 'B', 10), weg('A', 'C', 1), weg('C', 'B', 2)];
    expect(fussweg(wege, 'A')?.get('B')).toBe(3);
  });

  it('Kennungen ohne Rücksicht auf Schreibweise und Leerzeichen', () => {
    expect(fussweg([weg(' c.e.40 ', 'c.e.41', 1)], 'C.E.40')?.get('C.E.41')).toBe(1);
  });

  it('Gleitkommareste verändern die Summe nicht', () => {
    expect(fussweg([weg('A', 'B', 0.1), weg('B', 'C', 0.2)], 'A')?.get('C')).toBe(0.3);
  });

  it('Eintrag mit negativem Gewicht wird übergangen und protokolliert', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const strecken = fussweg([weg('A', 'B', -1), weg('A', 'C', 1)], 'A');
    expect(strecken?.has('B')).toBe(false);
    expect(strecken?.get('C')).toBe(1);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('Referenzraum ohne erfassten Laufweg: keine Strecken', () => {
    expect(fussweg([weg('A', 'B', 1)], 'Z')).toBeNull();
    expect(fussweg([], 'A')).toBeNull();
  });
});

describe('Nähe-Suche nach Fußweg ordnen', () => {
  const wege = [weg('REF', 'A.2', 4), weg('REF', 'B.1', 1), weg('REF', 'A.1', 1)];

  it('Näherer Raum zuerst, Gleichstand nach Kennung, alle kürzesten nächstgelegen', () => {
    const naehe = nachFussweg([frei('A.2'), frei('B.1'), frei('A.1')], wege, 'ref');
    expect(naehe?.raeume.map((r) => [r.roomId, r.minuten, r.naechstgelegen])).toEqual([
      ['A.1', 1, true],
      ['B.1', 1, true],
      ['A.2', 4, false],
    ]);
    expect(naehe?.ohneFussweg).toBe(0);
  });

  it('Näherer Raum ist belegt (nicht im Ergebnis der Suche): der nächste freie ist nächstgelegen', () => {
    const naehe = nachFussweg([frei('A.2')], wege, 'REF');
    expect(naehe?.raeume).toEqual([expect.objectContaining({ roomId: 'A.2', naechstgelegen: true })]);
  });

  it('Referenzraum ist selbst frei: er steht ohne Fußweg oben', () => {
    const naehe = nachFussweg([frei('A.1'), frei('REF')], wege, 'REF');
    expect(naehe?.raeume[0]).toMatchObject({ roomId: 'REF', minuten: 0, istReferenz: true, naechstgelegen: true });
    expect(naehe?.raeume[1]).toMatchObject({ roomId: 'A.1', naechstgelegen: false });
  });

  it('Näherer Raum als besetzt gemeldet: bleibt an seiner Stelle', () => {
    const naehe = nachFussweg([frei('A.2'), frei('B.1', 3)], wege, 'REF');
    expect(naehe?.raeume.map((r) => r.roomId)).toEqual(['B.1', 'A.2']);
  });

  it('zählt freie Räume ohne Verbindung zum Referenzraum', () => {
    const naehe = nachFussweg([frei('A.1'), frei('X.1'), frei('X.2')], wege, 'REF');
    expect(naehe?.raeume).toHaveLength(1);
    expect(naehe?.ohneFussweg).toBe(2);
  });
});
