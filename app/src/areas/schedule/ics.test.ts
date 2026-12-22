import { erzeugeIcs, type IcsEingabe, type IcsTexte } from './ics';
import type { CustomPlanEntry, OfficialPlanEntry, PlanEntry, PruefungPlanEntry } from './typen';

const texte: IcsTexte = {
  veranstaltung: (name, art) => `${name} (${art})`,
  pruefung: (name) => `Prüfung: ${name}`,
  lehrperson: (name) => `Lehrperson: ${name}`,
  bezeichnung: (name) => `Bezeichnung: ${name}`,
  quelle: 'Aus dem Raumplan abgeleitet.',
};

const basis = {
  deaktiviertBis: null,
  color: '#1E88E5',
  gruppenzugehoerig: true,
  abweichendeGruppe: false,
  akzeptierteKonflikte: [],
  gueltigVon: null,
  gueltigBis: null,
};

function offiziell(over: Partial<OfficialPlanEntry> = {}): OfficialPlanEntry {
  return {
    ...basis,
    kind: 'offiziell',
    id: 'a',
    weekday: 'Wed',
    timeBeginMin: 600,
    timeEndMin: 690,
    courseId: '43051',
    name: 'Analysis',
    courseType: 'V',
    lecturerName: 'Prof. Beispiel',
    studentSet: '*',
    roomId: 'A.2.02',
    ...over,
  };
}

function eigen(over: Partial<CustomPlanEntry> = {}): CustomPlanEntry {
  return {
    ...basis,
    kind: 'eigen',
    id: 'e',
    weekday: 'Mon',
    timeBeginMin: 840,
    timeEndMin: 900,
    title: 'Lerngruppe',
    wiederkehrend: true,
    ...over,
  };
}

function pruefung(over: Partial<PruefungPlanEntry> = {}): PruefungPlanEntry {
  return {
    ...basis,
    kind: 'pruefung',
    id: 'p',
    weekday: 'Mon',
    timeBeginMin: 540,
    timeEndMin: 660,
    bezeichnung: 'Mathematik 1',
    modulnummer: '41011',
    raeume: ['A.E.01', 'A.E.02'],
    beginn: '2027-02-08T09:00:00+01:00',
    ende: '2027-02-08T11:00:00+01:00',
    ...over,
  };
}

/** Mittag (Ortszeit) eines Tages als Unix-Sekunden, wie im Planbestand. */
const tag = (j: number, m: number, t: number) => Math.floor(new Date(j, m - 1, t, 12).getTime() / 1000);

const jetzt = new Date('2027-03-01T08:00:00Z');

function baue(entries: PlanEntry[], over: Partial<IcsEingabe> = {}) {
  return erzeugeIcs({
    entries,
    von: '2027-03-01',
    bis: '2027-04-30',
    arten: { offiziell: true, eigen: true, pruefung: true },
    jetzt,
    namen: {},
    texte,
    ...over,
  });
}

/** Entfaltete Zeilen der Datei. */
const zeilen = (text: string) => text.replace(/\r\n /g, '').split('\r\n').filter(Boolean);
const werte = (text: string, praefix: string) => zeilen(text).filter((z) => z.startsWith(praefix));

describe('iCal-Export', () => {
  it('schreibt einen Kalender mit CRLF, VERSION, PRODID, CALSCALE und DTSTAMP in UTC', () => {
    const { text, anzahl } = baue([offiziell()]);
    expect(anzahl).toBe(1);
    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:')).toBe(true);
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    expect(zeilen(text)).toContain('CALSCALE:GREGORIAN');
    expect(zeilen(text)).toContain('DTSTAMP:20270301T080000Z');
  });

  it('führt wöchentliche Termine als Serie mit TZID, erstem Vorkommen und UNTIL in UTC', () => {
    const z = zeilen(baue([offiziell()]).text);
    expect(z).toContain('DTSTART;TZID=Europe/Berlin:20270303T100000');
    expect(z).toContain('DTEND;TZID=Europe/Berlin:20270303T113000');
    // Letzter Mittwoch bis 30.04. ist der 28.04., Sommerzeit: 10:00 = 08:00 UTC.
    expect(z).toContain('RRULE:FREQ=WEEKLY;UNTIL=20270428T080000Z');
    expect(z).toContain('TZID:Europe/Berlin');
    expect(z).toContain('RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU');
    expect(z).toContain('RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU');
  });

  it('enthält das Vorkommen am ersten und am letzten Tag des Zeitraums', () => {
    const z = zeilen(baue([offiziell()], { von: '2027-03-03', bis: '2027-03-10' }).text);
    expect(z).toContain('DTSTART;TZID=Europe/Berlin:20270303T100000');
    expect(z).toContain('RRULE:FREQ=WEEKLY;UNTIL=20270310T090000Z');
  });

  it('beschränkt die Serie auf den Gültigkeitszeitraum und lässt leere Schnittmengen weg', () => {
    const z = zeilen(
      baue([offiziell({ gueltigVon: tag(2027, 3, 15), gueltigBis: tag(2027, 3, 24) })]).text,
    );
    expect(z).toContain('DTSTART;TZID=Europe/Berlin:20270317T100000');
    expect(z).toContain('RRULE:FREQ=WEEKLY;UNTIL=20270324T090000Z');

    const leer = baue([offiziell({ gueltigVon: tag(2027, 5, 1), gueltigBis: tag(2027, 6, 1) })]);
    expect(leer.anzahl).toBe(0);
    expect(leer.text).not.toContain('BEGIN:VEVENT');
    expect(leer.text).not.toContain('BEGIN:VTIMEZONE');
  });

  it('führt einmalige Termine ohne RRULE und nur, wenn das Datum im Zeitraum liegt', () => {
    const einmal = eigen({ wiederkehrend: false, gueltigVon: tag(2027, 3, 8), gueltigBis: tag(2027, 3, 8) });
    const { text } = baue([einmal]);
    expect(zeilen(text)).toContain('DTSTART;TZID=Europe/Berlin:20270308T140000');
    expect(text).not.toContain('FREQ=WEEKLY');
    expect(baue([einmal], { von: '2027-03-09' }).anzahl).toBe(0);
  });

  it('schreibt Prüfungen einmalig in UTC, mit Räumen und Quelle', () => {
    const z = zeilen(baue([pruefung()], { von: '2027-02-01', bis: '2027-02-28' }).text);
    expect(z).toContain('DTSTART:20270208T080000Z');
    expect(z).toContain('DTEND:20270208T100000Z');
    expect(z).toContain('SUMMARY:Prüfung: Mathematik 1');
    expect(z).toContain('LOCATION:A.E.01\\, A.E.02');
    expect(z).toContain('DESCRIPTION:Aus dem Raumplan abgeleitet.');
    expect(z.some((l) => l.startsWith('RRULE'))).toBe(false);
    expect(baue([pruefung()]).anzahl).toBe(0);
  });

  it('nimmt den eigenen Modulnamen und führt Lehrperson und offizielle Bezeichnung', () => {
    const z = zeilen(baue([offiziell()], { namen: { '43051': 'Ana' } }).text);
    expect(z).toContain('SUMMARY:Ana (V)');
    expect(z).toContain('LOCATION:A.2.02');
    expect(z).toContain('DESCRIPTION:Lehrperson: Prof. Beispiel\\nBezeichnung: Analysis');
    expect(werte(baue([offiziell()]).text, 'DESCRIPTION')).toEqual(['DESCRIPTION:Lehrperson: Prof. Beispiel']);
  });

  it('maskiert Sonderzeichen; ein Umbruch im Text erzeugt keine neue Eigenschaft', () => {
    const { text } = baue([eigen({ title: 'a\\b;c,d\r\nATTENDEE:x\rY:z\nEND:VEVENT\u0007', roomId: undefined })]);
    expect(zeilen(text)).toContain('SUMMARY:a\\\\b\\;c\\,d\\nATTENDEE:x\\nY:z\\nEND:VEVENT');
    expect(werte(text, 'ATTENDEE')).toEqual([]);
    expect(werte(text, 'END:VEVENT')).toHaveLength(1);
  });

  it('faltet bei 75 Oktetten, ohne Mehrbyte-Zeichen zu zerteilen', () => {
    const titel = `${'ä'.repeat(50)}${'😀'.repeat(30)}${'€'.repeat(40)}`;
    for (let versatz = 0; versatz < 5; versatz++) {
      const lang = `${'x'.repeat(versatz)}${titel}`;
      const { text } = baue([eigen({ title: lang })]);
      for (const zeile of text.split('\r\n')) {
        expect(Buffer.byteLength(zeile, 'utf8')).toBeLessThanOrEqual(75);
        // Ein zerteiltes Surrogatpaar überlebt den UTF-8-Rundweg nicht.
        expect(Buffer.from(zeile, 'utf8').toString('utf8')).toBe(zeile);
      }
      expect(zeilen(text)).toContain(`SUMMARY:${lang}`);
    }
  });

  it('bildet die UID aus der Kennung des Eintrags', () => {
    const uid = (over: Partial<IcsEingabe>) => werte(baue([offiziell()], over).text, 'UID:');
    expect(uid({})).toEqual(['UID:a@de.fsrfb4.app']);
    expect(uid({ von: '2027-04-01', jetzt: new Date('2027-04-01T00:00:00Z') })).toEqual(['UID:a@de.fsrfb4.app']);
  });

  it('legt ein Ende um 24:00 oder nach Mitternacht auf den Folgetag', () => {
    for (const [timeEndMin, erwartet] of [
      [1440, '20270304T000000'],
      [0, '20270304T000000'],
      [30, '20270304T003000'],
    ] as const) {
      const z = zeilen(baue([offiziell({ timeBeginMin: 1320, timeEndMin })]).text);
      expect(z).toContain(`DTEND;TZID=Europe/Berlin:${erwartet}`);
    }
  });

  it('lässt dauerhaft deaktivierte und eingeblendete Termine weg', () => {
    const { anzahl } = baue([
      offiziell({ deaktiviertBis: 'dauerhaft' }),
      offiziell({ id: 'b', einblendung: { art: 'alternative', modulKey: '43051' } }),
    ]);
    expect(anzahl).toBe(0);
  });

  it('nimmt bei einer befristeten Deaktivierung genau das betroffene Vorkommen aus', () => {
    const bis = Math.floor(new Date(2027, 2, 3, 11, 30).getTime() / 1000);
    const z = zeilen(baue([offiziell({ deaktiviertBis: bis })]).text);
    expect(z).toContain('DTSTART;TZID=Europe/Berlin:20270303T100000');
    expect(z).toContain('EXDATE;TZID=Europe/Berlin:20270303T100000');
    expect(z.filter((l) => l.startsWith('EXDATE'))).toHaveLength(1);
  });

  it('exportiert nach Ablauf der Deaktivierung wieder alle Vorkommen', () => {
    const bis = Math.floor(new Date(2027, 2, 3, 11, 30).getTime() / 1000);
    const { text } = baue([offiziell({ deaktiviertBis: bis })], { jetzt: new Date('2027-03-04T00:00:00Z') });
    expect(text).not.toContain('EXDATE');
  });

  it('lässt ein einziges ausgenommenes Vorkommen ganz weg', () => {
    const bis = Math.floor(new Date(2027, 2, 3, 11, 30).getTime() / 1000);
    expect(baue([offiziell({ deaktiviertBis: bis })], { bis: '2027-03-03' }).anzahl).toBe(0);
    const einmal = eigen({
      weekday: 'Wed',
      wiederkehrend: false,
      gueltigVon: tag(2027, 3, 3),
      gueltigBis: tag(2027, 3, 3),
      deaktiviertBis: bis,
    });
    expect(baue([einmal]).anzahl).toBe(0);
  });

  it('nimmt keine Feiertage aus', () => {
    // Der 26.03.2027 ist Karfreitag.
    const { text } = baue([offiziell({ weekday: 'Fri' })], { von: '2027-03-26', bis: '2027-03-26' });
    expect(zeilen(text)).toContain('DTSTART;TZID=Europe/Berlin:20270326T100000');
    expect(text).not.toContain('EXDATE');
  });
});

describe('Auswahl der Terminarten beim Export', () => {
  const alle = [offiziell(), eigen(), pruefung({ beginn: '2027-03-08T09:00:00+01:00', ende: '2027-03-08T11:00:00+01:00' })];

  it.each([
    ['offiziell', 'UID:a@de.fsrfb4.app'],
    ['eigen', 'UID:e@de.fsrfb4.app'],
    ['pruefung', 'UID:p@de.fsrfb4.app'],
  ] as const)('enthält bei alleiniger Wahl von %s nur diese', (art, uid) => {
    const arten = { offiziell: false, eigen: false, pruefung: false, [art]: true };
    const { text, anzahl } = baue(alle, { arten });
    expect(anzahl).toBe(1);
    expect(werte(text, 'UID:')).toEqual([uid]);
  });

  it('enthält ohne gewählte Art nichts', () => {
    expect(baue(alle, { arten: { offiziell: false, eigen: false, pruefung: false } }).anzahl).toBe(0);
  });
});
