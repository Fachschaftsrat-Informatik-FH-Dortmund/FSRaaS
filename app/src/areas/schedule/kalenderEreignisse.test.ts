import type { Exporttermin, Wanduhrzeit } from './ics';
import { kalenderEreignisse } from './kalenderEreignisse';

function serie(over: Partial<Wanduhrzeit> = {}): Exporttermin {
  return {
    id: 'a',
    titel: 'Analysis (V)',
    ort: 'A.2.02',
    beschreibung: 'Lehrperson: X',
    zeit: {
      art: 'wanduhr',
      einmalig: false,
      tage: ['2027-03-17', '2027-03-24', '2027-03-31'],
      ausgenommen: null,
      beginnMin: 600,
      endeMin: 690,
      ...over,
    },
  };
}

describe('Kalenderexport in Gerätekalender', () => {
  it('macht aus einer Serie einen wöchentlichen Eintrag in Ortszeit der Hochschule', () => {
    expect(kalenderEreignisse([serie()])).toEqual([
      {
        titel: 'Analysis (V)',
        ort: 'A.2.02',
        notizen: 'Lehrperson: X',
        beginn: new Date('2027-03-17T09:00:00Z'),
        ende: new Date('2027-03-17T10:30:00Z'),
        zeitzone: 'Europe/Berlin',
        wochen: 3,
      },
    ]);
  });

  it('teilt die Serie am deaktivierten Vorkommen, über die Zeitumstellung hinweg', () => {
    const teile = kalenderEreignisse([serie({ ausgenommen: '2027-03-24' })]);
    // Ab dem 28.03.2027 gilt Sommerzeit: 10:00 Uhr ist dann 08:00 UTC.
    expect(teile.map((e) => [e.beginn.toISOString(), e.wochen])).toEqual([
      ['2027-03-17T09:00:00.000Z', 1],
      ['2027-03-31T08:00:00.000Z', 1],
    ]);
  });

  it.each([['2027-03-17'], ['2027-03-31']])('kürzt die Serie, wenn %s am Rand ausfällt', (ausgenommen) => {
    const teile = kalenderEreignisse([serie({ ausgenommen })]);
    expect(teile.map((e) => e.wochen)).toEqual([2]);
  });

  it('legt ein Ende nach Mitternacht auf den Folgetag', () => {
    const [e] = kalenderEreignisse([serie({ beginnMin: 1380, endeMin: 1500 })]);
    expect(e!.ende.toISOString()).toBe('2027-03-18T00:00:00.000Z');
  });

  it('übernimmt eine Prüfung als einmaligen Eintrag', () => {
    const beginn = new Date('2027-02-08T08:00:00Z');
    const ende = new Date('2027-02-08T10:00:00Z');
    const [e] = kalenderEreignisse([{ ...serie(), zeit: { art: 'zeitpunkt', beginn, ende } }]);
    expect(e).toMatchObject({ beginn, ende, wochen: 1 });
  });
});
