import { RE2JS, RE2JSException, RE2JSSyntaxException } from 're2js';

import type { Klassifizierung, Meldung } from './api';

// Filter, Suche und erweiterte Suche der Meldungsliste (Capability `news`,
// Change `news-filter-und-suche`). Reine Logik ohne React; arbeitet nur auf
// dem geladenen Bestand, nichts davon verlässt das Gerät oder wird gespeichert.
//
// Reguläre Ausdrücke der Nutzerin laufen ausschließlich über RE2JS (lineare
// Laufzeit), nie über `RegExp`: Eine laufende `RegExp`-Auswertung lässt sich in
// React Native nicht abbrechen.

export type Zeitraum = 'alle' | '7' | '30' | '90';
export const ZEITRAEUME: readonly Zeitraum[] = ['alle', '7', '30', '90'];
export const KLASSIFIZIERUNGEN: readonly Klassifizierung[] = ['fsr-news', 'fb-aktuelles', 'event-erinnerung'];

export interface Filter {
  /** Leer bedeutet: alle. */
  klassifizierungen: Klassifizierung[];
  /** Leer bedeutet: alle. */
  verteiler: string[];
  zeitraum: Zeitraum;
}

export const KEIN_FILTER: Filter = { klassifizierungen: [], verteiler: [], zeitraum: 'alle' };

/** Anzahl der gesetzten Filtermerkmale (nicht der gewählten Werte). */
export function anzahlMerkmale(filter: Filter): number {
  return (
    Number(filter.klassifizierungen.length > 0) +
    Number(filter.verteiler.length > 0) +
    Number(filter.zeitraum !== 'alle')
  );
}

const TAG_MS = 24 * 60 * 60 * 1000;

/**
 * Alle gesetzten Merkmale müssen zutreffen. Ist ein Zeitraum gewählt, fällt eine
 * Meldung ohne lesbaren Zeitpunkt heraus: Ihre Zugehörigkeit ist nicht belegbar.
 */
export function filtern(meldungen: readonly Meldung[], filter: Filter, jetzt: Date): Meldung[] {
  const ab = filter.zeitraum === 'alle' ? null : jetzt.getTime() - Number(filter.zeitraum) * TAG_MS;
  return meldungen.filter((m) => {
    if (filter.klassifizierungen.length > 0 && !filter.klassifizierungen.includes(m.klassifizierung)) return false;
    if (filter.verteiler.length > 0 && !filter.verteiler.includes(m.quelle ?? '')) return false;
    if (ab === null) return true;
    // NaN (fehlend oder unlesbar) erfüllt den Vergleich nie.
    return Date.parse(m.veroeffentlichtAm ?? '') >= ab;
  });
}

/** Im Bestand vorkommende Verteiler, ohne Dopplungen, alphabetisch. */
export function verteilerWerte(meldungen: readonly Meldung[]): string[] {
  const werte = new Set<string>();
  for (const m of meldungen) if (m.quelle) werte.add(m.quelle);
  return [...werte].sort((a, b) => a.localeCompare(b, 'de'));
}

/** Durchsuchte Felder, je Feld getrennt: Titel, Text, Verteiler. */
const felder = (m: Meldung) => [m.titel, m.text, m.quelle ?? ''].filter((f) => f !== '');

/** Einfache Suche: Teilzeichenkette ohne Beachtung der Groß-/Kleinschreibung. */
export function einfachSuchen(meldungen: readonly Meldung[], begriff: string): Meldung[] {
  const gesucht = begriff.trim().toLowerCase();
  if (gesucht === '') return [...meldungen];
  return meldungen.filter((m) => felder(m).some((f) => f.toLowerCase().includes(gesucht)));
}

/** Höchstlänge der Eingabe (Zeichen). */
export const MAX_AUSDRUCK_LAENGE = 200;

/**
 * Höchste Programmgröße eines übersetzten Ausdrucks. Ein einzelner Feldvergleich
 * ist nicht unterbrechbar und kostet höchstens „Programmgröße × Textlänge";
 * ohne diese Grenze brauchen Ausdrücke wie `.{1000}.{1000}` Sekunden je Feld.
 */
export const MAX_PROGRAMMGROESSE = 500;

export type Ausdruck =
  | { art: 'gueltig'; re: RE2JS }
  | { art: 'syntaxfehler'; grund: string }
  | { art: 'nicht-unterstuetzt' }
  | { art: 'zu-aufwendig' };

/** Rückverweise sowie Vor- und Rückschau kennt RE2 nicht. */
function istNichtUnterstuetzt(fehler: RE2JSSyntaxException): boolean {
  const stelle = fehler.input ?? '';
  return (
    ['(?=', '(?!', '(?<=', '(?<!'].some((anfang) => stelle.startsWith(anfang)) ||
    (fehler.error === 'invalid escape sequence' && /^\\[1-9k]/.test(stelle))
  );
}

export function ausdruckUebersetzen(quelle: string, grossKleinBeachten: boolean): Ausdruck {
  try {
    const re = RE2JS.compile(quelle, grossKleinBeachten ? 0 : RE2JS.CASE_INSENSITIVE);
    return re.programSize() > MAX_PROGRAMMGROESSE ? { art: 'zu-aufwendig' } : { art: 'gueltig', re };
  } catch (fehler) {
    if (!(fehler instanceof RE2JSException)) throw fehler;
    if (fehler instanceof RE2JSSyntaxException && istNichtUnterstuetzt(fehler)) return { art: 'nicht-unterstuetzt' };
    return { art: 'syntaxfehler', grund: fehler.message };
  }
}

/** Nach dieser Zeit gibt die Auswertung die Ereignisschleife frei. */
export const SCHEIBE_MS = 12;
/** Feste Obergrenze der gesamten Auswertung. */
export const OBERGRENZE_MS = 1000;

export interface AuswertungOptionen {
  signal?: AbortSignal;
  uhr?: () => number;
  abgeben?: () => Promise<void>;
}

export interface Auswertung {
  /** Kennungen der Treffer. */
  treffer: Set<string>;
  /** Obergrenze erreicht: `treffer` ist unvollständig. */
  abgebrochen: boolean;
}

const naechsterDurchlauf = () => new Promise<void>((fertig) => setTimeout(fertig, 0));

/**
 * Wertet den Ausdruck in Zeitscheiben aus. Liefert `null`, wenn die Auswertung
 * über `signal` verworfen wurde (neue Eingabe); ihr Ergebnis gilt dann nicht.
 */
export async function ausdruckSuchen(
  meldungen: readonly Meldung[],
  re: RE2JS,
  { signal, uhr = Date.now, abgeben = naechsterDurchlauf }: AuswertungOptionen = {},
): Promise<Auswertung | null> {
  const treffer = new Set<string>();
  // Vor Beginn abgeben, damit die Eingabe zuerst gezeichnet wird.
  await abgeben();
  const start = uhr();
  let scheibe = start;
  for (const m of meldungen) {
    for (const feld of felder(m)) {
      if (signal?.aborted) return null;
      let jetzt = uhr();
      if (jetzt - scheibe >= SCHEIBE_MS && jetzt - start < OBERGRENZE_MS) {
        await abgeben();
        if (signal?.aborted) return null;
        jetzt = scheibe = uhr();
      }
      if (jetzt - start >= OBERGRENZE_MS) return { treffer, abgebrochen: true };
      if (re.test(feld)) {
        treffer.add(m.id);
        break;
      }
    }
  }
  return signal?.aborted ? null : { treffer, abgebrochen: false };
}
