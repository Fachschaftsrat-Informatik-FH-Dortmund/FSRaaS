import type { Meldung } from './api';
import {
  anzahlMerkmale,
  ausdruckSuchen,
  ausdruckUebersetzen,
  einfachSuchen,
  filtern,
  KEIN_FILTER,
  MAX_PROGRAMMGROESSE,
  OBERGRENZE_MS,
  SCHEIBE_MS,
  verteilerWerte,
} from './suche';

const jetzt = new Date('2026-12-22T12:00:00Z');
const vor = (tage: number) => new Date(jetzt.getTime() - tage * 86_400_000).toISOString();

const meldung = (id: string, extra: Partial<Meldung> = {}): Meldung => ({
  id,
  titel: `Titel ${id}`,
  text: `Text ${id}`,
  veroeffentlichtAm: vor(1),
  klassifizierung: 'fsr-news',
  quelle: 'FSR FB4',
  ...extra,
});

const ids = (liste: readonly Meldung[]) => liste.map((m) => m.id);

const gueltig = (quelle: string, beachten = false) => {
  const a = ausdruckUebersetzen(quelle, beachten);
  if (a.art !== 'gueltig') throw new Error(`nicht gültig: ${a.art}`);
  return a.re;
};

const sofort = () => Promise.resolve();

describe('Kombinierbare Filterung der Meldungsliste', () => {
  const bestand = [
    meldung('passt'),
    meldung('andereArt', { klassifizierung: 'fb-aktuelles' }),
    meldung('andererVerteiler', { quelle: 'Dekanat' }),
    meldung('zuAlt', { veroeffentlichtAm: vor(8) }),
    meldung('ohneZeit', { veroeffentlichtAm: null }),
  ];

  it('verknüpft Klassifizierung, Verteiler und Zeitraum mit UND', () => {
    const filter = { klassifizierungen: ['fsr-news' as const], verteiler: ['FSR FB4'], zeitraum: '7' as const };
    expect(ids(filtern(bestand, filter, jetzt))).toEqual(['passt']);
    expect(anzahlMerkmale(filter)).toBe(3);
  });

  it('leere Auswahl bedeutet alle, auch Meldungen ohne Zeitpunkt', () => {
    expect(filtern(bestand, KEIN_FILTER, jetzt)).toHaveLength(5);
  });

  it('Mehrfachauswahl und die Zeiträume 30 und 90 Tage', () => {
    const alt = [meldung('t29', { veroeffentlichtAm: vor(29) }), meldung('t89', { veroeffentlichtAm: vor(89) })];
    expect(ids(filtern(alt, { ...KEIN_FILTER, zeitraum: '30' }, jetzt))).toEqual(['t29']);
    expect(ids(filtern(alt, { ...KEIN_FILTER, zeitraum: '90' }, jetzt))).toEqual(['t29', 't89']);
    expect(
      filtern(bestand, { ...KEIN_FILTER, klassifizierungen: ['fsr-news', 'fb-aktuelles'] }, jetzt),
    ).toHaveLength(5);
  });

  it('bietet als Verteiler die Werte des Bestands ohne Dopplung an', () => {
    expect(verteilerWerte([...bestand, meldung('ohne', { quelle: undefined })])).toEqual(['Dekanat', 'FSR FB4']);
  });
});

describe('Suche über Titel und Text', () => {
  it('findet Treffer in Titel oder Text', () => {
    const bestand = [meldung('a', { titel: 'Sommerfest' }), meldung('b', { text: 'Das Sommerfest fällt aus' }), meldung('c')];
    expect(ids(einfachSuchen(bestand, 'Sommerfest'))).toEqual(['a', 'b']);
  });

  it('leere Eingabe oder nur Leerraum ist keine Suche; Randleerraum zählt nicht', () => {
    const bestand = [meldung('a'), meldung('b')];
    expect(einfachSuchen(bestand, '   ')).toHaveLength(2);
    expect(ids(einfachSuchen(bestand, '  Titel b '))).toEqual(['b']);
  });
});

describe('Suche ohne Beachtung von Groß-/Kleinschreibung', () => {
  it('findet „Klausur" mit „klausur"', () => {
    expect(ids(einfachSuchen([meldung('a', { titel: 'Klausur' })], 'klausur'))).toEqual(['a']);
  });
});

describe('Textsuche über Quelle/Verteiler', () => {
  it('findet einen Treffer, der nur im Verteiler steht', () => {
    expect(ids(einfachSuchen([meldung('a', { quelle: 'Prüfungsamt' }), meldung('b')], 'prüfungsamt'))).toEqual(['a']);
  });
});

describe('Erweiterter Suchmodus mit regulärem Ausdruck', () => {
  it('wertet über Titel, Text und Verteiler aus, je Feld getrennt', async () => {
    const bestand = [
      meldung('titel', { titel: 'Raum C.1.31' }),
      meldung('text', { text: 'Raum C.2.02' }),
      meldung('quelle', { quelle: 'Raum C.3' }),
      meldung('ueberFelder', { titel: 'Raum', text: 'C.1' }),
    ];
    const ergebnis = await ausdruckSuchen(bestand, gueltig(String.raw`^Raum C\.\d`), { abgeben: sofort });
    expect([...ergebnis!.treffer]).toEqual(['titel', 'text', 'quelle']);
    expect(ergebnis!.abgebrochen).toBe(false);
  });
});

describe('Kennzeichnung eines ungültigen regulären Ausdrucks', () => {
  it.each(['(', '[', 'a**', ')', '\\', 'x{1001}', '(?i'])('meldet %j als Syntaxfehler mit Grund', (quelle) => {
    const a = ausdruckUebersetzen(quelle, false);
    expect(a.art).toBe('syntaxfehler');
    expect(a.art === 'syntaxfehler' && a.grund).toBeTruthy();
  });
});

describe('Hinweis auf nicht unterstützte Ausdrucksbestandteile', () => {
  it.each(['a(?=b)', 'a(?!b)', '(?<=a)b', '(?<!a)b', String.raw`(a)\1`, String.raw`(?<n>a)\k<n>`])(
    'erkennt %j als nicht unterstützt',
    (quelle) => {
      expect(ausdruckUebersetzen(quelle, false).art).toBe('nicht-unterstuetzt');
    },
  );
});

describe('Wahl der Groß-/Kleinschreibung im erweiterten Suchmodus', () => {
  it('ignoriert die Schreibweise als Voreinstellung und beachtet sie auf Wunsch', () => {
    expect(gueltig('klausur').test('Klausur')).toBe(true);
    expect(gueltig('klausur', true).test('Klausur')).toBe(false);
  });
});

describe('Laufzeitbegrenzung der Ausdrucksauswertung', () => {
  it('Ausdruck mit katastrophalem Backtracking: (a+)+$ gegen eine lange Zeichenkette endet innerhalb der Grenze', async () => {
    const bestand = [meldung('lang', { text: `${'a'.repeat(100_000)}!` })];
    const vorher = Date.now();
    const ergebnis = await ausdruckSuchen(bestand, gueltig('(a+)+$'));
    expect(Date.now() - vorher).toBeLessThan(OBERGRENZE_MS);
    expect(ergebnis).toEqual({ treffer: new Set(), abgebrochen: false });
  });

  const viele = Array.from({ length: 100 }, (_, i) => meldung(String(i), { titel: 'x', text: 'x', quelle: 'x' }));

  it('bricht an der Obergrenze ab und liefert das Teilergebnis', async () => {
    let zeit = 0;
    const ergebnis = await ausdruckSuchen(viele, gueltig('x'), { uhr: () => (zeit += 100), abgeben: sofort });
    expect(ergebnis!.abgebrochen).toBe(true);
    expect(ergebnis!.treffer.size).toBeGreaterThan(0);
    expect(ergebnis!.treffer.size).toBeLessThan(viele.length);
  });

  it('gibt nach jeder Zeitscheibe die Ereignisschleife frei', async () => {
    let zeit = 0;
    const abgeben = jest.fn(sofort);
    await ausdruckSuchen(viele, gueltig('x'), { uhr: () => (zeit += SCHEIBE_MS / 2), abgeben });
    expect(abgeben.mock.calls.length).toBeGreaterThan(10);
  });

  it('verwirft eine überholte Auswertung', async () => {
    const abbruch = new AbortController();
    const lauf = ausdruckSuchen(viele, gueltig('x'), { signal: abbruch.signal });
    abbruch.abort();
    await expect(lauf).resolves.toBeNull();
  });

  it('wertet einen Ausdruck mit zu großem Verarbeitungsaufwand nicht aus', () => {
    expect(ausdruckUebersetzen('.{1000}.{1000}', false).art).toBe('zu-aufwendig');
    expect(gueltig('klaus.{0,100}raum').programSize()).toBeLessThanOrEqual(MAX_PROGRAMMGROESSE);
  });
});
