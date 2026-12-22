import {
  abgleiche,
  alsPlanEintrag,
  istImPlan,
  istKuenftig,
  normalisiereBezeichnung,
  pruefungenZuVeranstaltungen,
  suchePruefungen,
  type Pruefungstermin,
} from './pruefungen';
import type { OfficialPlanEntry, PruefungPlanEntry } from './typen';

/** ISO-Zeitpunkt zu einer Ortszeit — unabhängig von der Zeitzone des Testlaufs. */
const iso = (monat: number, tag: number, stunde: number, minute = 0) =>
  new Date(2027, monat - 1, tag, stunde, minute).toISOString();

function termin(over: Partial<Pruefungstermin> = {}): Pruefungstermin {
  return {
    modulnummer: '42012',
    bezeichnung: 'Softwaretechnik 1',
    raeume: ['A.E.01'],
    beginn: iso(2, 8, 9),
    ende: iso(2, 8, 11),
    ...over,
  };
}

const imPlan = (over: Partial<Pruefungstermin> = {}, id = 'p1'): PruefungPlanEntry =>
  alsPlanEintrag(termin(over), id);

const JETZT = new Date(2027, 0, 4, 12, 0);

describe('Auswahl aus dem offiziellen Prüfungsplan', () => {
  it('übernimmt Datum, Wochentag und Uhrzeit in der Ortszeit', () => {
    const e = imPlan();
    expect(e).toMatchObject({
      kind: 'pruefung',
      modulnummer: '42012',
      bezeichnung: 'Softwaretechnik 1',
      weekday: 'Mon',
      timeBeginMin: 540,
      timeEndMin: 660,
      gruppenzugehoerig: true,
      deaktiviertBis: null,
    });
    expect(e.gueltigVon).toBe(e.gueltigBis);
    expect(new Date(e.gueltigVon! * 1000).getHours()).toBe(12);
    expect(new Date(e.gueltigVon! * 1000).getDate()).toBe(8);
  });

  it.each([
    ['vor der Umstellung auf Sommerzeit', 3, 27, 'Sat'],
    ['am Tag der Umstellung auf Sommerzeit', 3, 28, 'Sun'],
    ['am Tag der Umstellung auf Winterzeit', 10, 31, 'Sun'],
  ] as const)('behält die Wanduhrzeit %s', (_name, monat, tag, wochentag) => {
    const e = imPlan({ beginn: iso(monat, tag, 8, 15), ende: iso(monat, tag, 10, 45) });
    expect(e).toMatchObject({ weekday: wochentag, timeBeginMin: 495, timeEndMin: 645 });
    expect(new Date(e.gueltigVon! * 1000).getDate()).toBe(tag);
  });

  it('rechnet eine Angabe mit Zeitversatz in denselben Zeitpunkt um', () => {
    const e = imPlan({ beginn: '2027-07-15T08:00:00+02:00', ende: '2027-07-15T10:00:00+02:00' });
    const beginn = new Date(Date.UTC(2027, 6, 15, 6, 0));
    expect(e.timeBeginMin).toBe(beginn.getHours() * 60 + beginn.getMinutes());
    expect(e.timeEndMin - e.timeBeginMin).toBe(120);
  });

  it('findet Nachholprüfungen über alle Wörter, ohne Groß- und Kleinschreibung', () => {
    const bestand = [termin(), termin({ bezeichnung: 'Mathematik für Informatik 2', modulnummer: '41107' })];
    expect(suchePruefungen(bestand, 'informatik MATHE')).toEqual([bestand[1]]);
    expect(suchePruefungen(bestand, '42012')).toEqual([bestand[0]]);
    expect(suchePruefungen(bestand, 'informatik technik')).toEqual([]);
  });

  it('findet eine Modulnummer auch im Text einer Prüfung ohne Modulbezug', () => {
    const bestand = [termin({ modulnummer: null, bezeichnung: '41065 A / 43076 B' })];
    expect(suchePruefungen(bestand, '43076')).toEqual(bestand);
  });

  it('ordnet Prüfungen über die Modulnummer den Veranstaltungen des Plans zu', () => {
    const veranstaltung = { kind: 'offiziell', courseId: '42012' } as OfficialPlanEntry;
    const ohneNummer = { kind: 'offiziell', courseId: '' } as OfficialPlanEntry;
    const bestand = [termin(), termin({ modulnummer: '41107' }), termin({ modulnummer: null })];
    expect(pruefungenZuVeranstaltungen(bestand, [veranstaltung, ohneNummer])).toEqual([bestand[0]]);
  });

  it('erkennt eine bereits übernommene Prüfung', () => {
    const entries = [imPlan()];
    expect(istImPlan(entries, termin({ bezeichnung: '  softwaretechnik   1 ' }))?.id).toBe('p1');
    expect(istImPlan(entries, termin({ beginn: iso(3, 8, 9), ende: iso(3, 8, 11) }))).toBeUndefined();
  });

  it('normalisiert zerlegte Umlaute', () => {
    expect(normalisiereBezeichnung('Pru\u0308fung')).toBe(normalisiereBezeichnung('PRÜFUNG'));
  });
});

describe('Benachrichtigung bei Prüfungsplan-Aktualisierung', () => {
  it('meldet nichts, wenn sich die ausgewählte Prüfung nicht geändert hat', () => {
    const bestand = [termin({ raeume: ['A.E.01'] }), termin({ modulnummer: '41107' })];
    expect(abgleiche([imPlan()], bestand, JETZT)).toEqual([]);
  });

  it.each([
    ['die Zeit', { beginn: iso(2, 9, 9), ende: iso(2, 9, 11) }],
    ['die Räume', { raeume: ['B.E.02'] }],
  ])('meldet eine geänderte Prüfung, wenn sich %s ändern', (_name, aenderung) => {
    const neu = termin(aenderung);
    expect(abgleiche([imPlan()], [neu], JETZT)).toEqual([{ art: 'geaendert', eintrag: imPlan(), neu }]);
  });

  it('meldet eine entfallene Prüfung, auch wenn das Modul anders benannt weitergeführt wird', () => {
    const bestand = [termin({ bezeichnung: 'Softwaretechnik 2' }), termin({ modulnummer: null })];
    expect(abgleiche([imPlan()], bestand, JETZT)).toEqual([{ art: 'entfallen', eintrag: imPlan() }]);
  });

  it('meldet mehrere Kandidaten ohne zeitgleichen als mehrdeutig', () => {
    const kandidaten = [
      termin({ beginn: iso(2, 9, 9), ende: iso(2, 9, 11) }),
      termin({ beginn: iso(3, 9, 9), ende: iso(3, 9, 11) }),
    ];
    expect(abgleiche([imPlan()], kandidaten, JETZT)).toEqual([
      { art: 'mehrdeutig', eintrag: imPlan(), kandidaten },
    ]);
  });

  it('hält bei mehreren Terminen den zeitgleichen für dieselbe Prüfung', () => {
    const bestand = [termin(), termin({ beginn: iso(3, 9, 9), ende: iso(3, 9, 11) })];
    expect(abgleiche([imPlan()], bestand, JETZT)).toEqual([]);
  });

  it('rechnet einen Termin, den ein anderer Eintrag belegt, nicht als Ersatz', () => {
    const zweit = { beginn: iso(3, 9, 9), ende: iso(3, 9, 11) };
    const eintraege = [imPlan(), imPlan(zweit, 'p2')];
    expect(abgleiche(eintraege, [termin(zweit)], JETZT)).toEqual([{ art: 'entfallen', eintrag: eintraege[0] }]);
  });

  it('ignoriert vergangene Prüfungen', () => {
    const alt = imPlan({ beginn: iso(1, 2, 9), ende: iso(1, 2, 11) });
    expect(istKuenftig(alt, JETZT)).toBe(false);
    expect(abgleiche([alt], [], JETZT)).toEqual([]);
  });
});
