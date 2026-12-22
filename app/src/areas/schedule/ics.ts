// Requirements „iCal-Export" und „Auswahl der Terminarten beim Export": der
// Plan als iCalendar-Text (RFC 5545). Reine Funktion, keine Bibliothek.
// `sammleTermine` bestimmt, was ein Export enthält; die Übertragung in den
// Gerätekalender (`kalenderEreignisse.ts`) baut auf derselben Auswahl auf.
//
// Offizielle und eigene Termine tragen Wanduhrzeiten der Hochschule und stehen
// mit `TZID=Europe/Berlin` in der Datei — unabhängig von der Zeitzone des
// Geräts. Prüfungen sind Zeitpunkte und stehen in UTC.

import { eigenerNameVon, offiziellerTitel, type Modulnamen } from './modulnamen';
import { istAktiv } from './time';
import type { CustomPlanEntry, OfficialPlanEntry, PlanEntry, PruefungPlanEntry } from './typen';
import { isoDatumVon } from './wochenansicht';
import { imGueltigkeitszeitraum, verschiebeDatum, wochentagVonDatum } from './wochenrechnung';

export type Terminarten = Record<PlanEntry['kind'], boolean>;

export interface IcsTexte {
  veranstaltung: (name: string, art: string) => string;
  pruefung: (name: string) => string;
  lehrperson: (name: string) => string;
  bezeichnung: (name: string) => string;
  /** Hinweis auf die Quelle der Prüfungstermine. */
  quelle: string;
}

export interface IcsEingabe {
  entries: readonly PlanEntry[];
  /** Exportzeitraum als ISO-Daten `"YYYY-MM-DD"`, beide Tage eingeschlossen. */
  von: string;
  bis: string;
  arten: Terminarten;
  jetzt: Date;
  namen: Modulnamen;
  texte: IcsTexte;
}

export interface IcsDatei {
  text: string;
  /** Zahl der enthaltenen Termine (eine Serie zählt einmal). */
  anzahl: number;
}

/** Ein Termin des Exports, unabhängig vom Zielformat. */
export interface Exporttermin {
  /** Kennung des Planeintrags. */
  id: string;
  titel: string;
  ort: string | undefined;
  beschreibung: string | undefined;
  zeit: Wanduhrzeit | Zeitpunkt;
}

/** Offizieller oder eigener Termin: Tage und Minuten in Ortszeit der Hochschule. */
export interface Wanduhrzeit {
  art: 'wanduhr';
  /** Einmaliger Termin; `tage` hat dann genau einen Eintrag. */
  einmalig: boolean;
  /** Lückenlos wöchentlich, mindestens ein Tag. */
  tage: string[];
  /** Darin enthaltener Tag, der ausfällt. */
  ausgenommen: string | null;
  beginnMin: number;
  /** Nie vor `beginnMin`; ab 1440 am Folgetag. */
  endeMin: number;
}

/** Prüfung. */
export interface Zeitpunkt {
  art: 'zeitpunkt';
  beginn: Date;
  /** Nie vor `beginn`. */
  ende: Date;
}

export const ZONE = 'Europe/Berlin';
const UID_DOMAIN = 'de.fsrfb4.app';
const ZEILE_MAX_OKTETTE = 75;

// EU-Regel: Umstellung am letzten Sonntag im März und Oktober.
const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${ZONE}`,
  'BEGIN:DAYLIGHT',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'END:STANDARD',
  'END:VTIMEZONE',
];

/** `YYYYMMDDTHHMMSSZ`. */
function utcStempel(zeitpunkt: Date): string {
  return `${zeitpunkt.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
}

/** Wanduhrzeit `YYYYMMDDTHHMMSS`; `minuten` ab 1440 liegen am Folgetag. */
function ortszeit(datum: string, minuten: number): string {
  const tag = verschiebeDatum(datum, Math.floor(minuten / 1440)).replace(/-/g, '');
  const rest = minuten % 1440;
  const zwei = (n: number) => String(n).padStart(2, '0');
  return `${tag}T${zwei(Math.floor(rest / 60))}${zwei(rest % 60)}00`;
}

/** 01:00 UTC am letzten Sonntag des Monats (März oder Oktober, beide 31 Tage). */
function umstellung(jahr: number, monat: number): number {
  const letzter = new Date(Date.UTC(jahr, monat - 1, 31)).getUTCDay();
  return Date.UTC(jahr, monat - 1, 31 - letzter, 1);
}

/** Wanduhrzeit in Europe/Berlin als UTC-Zeitpunkt. */
export function berlinZuUtc(datum: string, minuten: number): Date {
  const [j, m, t] = datum.split('-').map(Number);
  const wanduhr = Date.UTC(j!, m! - 1, t!, 0, minuten);
  const sommer = wanduhr - 2 * 3_600_000;
  const istSommer = sommer >= umstellung(j!, 3) && sommer < umstellung(j!, 10);
  return new Date(istSommer ? sommer : wanduhr - 3_600_000);
}

/** TEXT-Wert nach RFC 5545, Abschnitt 3.3.11; übrige Steuerzeichen entfallen. */
function text(wert: string): string {
  return wert
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/[\u0000-\u0008\u000A-\u001F\u007F]/g, '');
}

function oktette(zeichen: string): number {
  const code = zeichen.codePointAt(0)!;
  if (code < 0x80) return 1;
  if (code < 0x800) return 2;
  return code < 0x10000 ? 3 : 4;
}

/** Faltet eine Zeile bei 75 Oktetten, ohne ein Zeichen zu zerteilen. */
function falte(zeile: string): string {
  let ergebnis = '';
  let laenge = 0;
  // `for…of` läuft über Codepunkte, Surrogatpaare bleiben zusammen.
  for (const zeichen of zeile) {
    const n = oktette(zeichen);
    if (laenge + n > ZEILE_MAX_OKTETTE) {
      ergebnis += '\r\n ';
      laenge = 1;
    }
    ergebnis += zeichen;
    laenge += n;
  }
  return ergebnis;
}

/** Alle Tage des Zeitraums, an denen die wöchentliche Serie stattfindet. */
function vorkommen(entry: OfficialPlanEntry | CustomPlanEntry, von: string, bis: string): string[] {
  let datum = von;
  while (wochentagVonDatum(datum) !== entry.weekday) datum = verschiebeDatum(datum, 1);
  const tage: string[] = [];
  for (; datum <= bis; datum = verschiebeDatum(datum, 7)) {
    if (imGueltigkeitszeitraum(datum, entry.gueltigVon, entry.gueltigBis)) tage.push(datum);
  }
  return tage;
}

/**
 * Tag des Vorkommens, das eine laufende befristete Deaktivierung trifft: der
 * des gespeicherten Endzeitpunkts (`endeDesNaechstenVorkommens`).
 */
function ausgenommenerTag(entry: PlanEntry, jetztSek: number): string | null {
  if (istAktiv(entry, jetztSek) || typeof entry.deaktiviertBis !== 'number') return null;
  return isoDatumVon(new Date(entry.deaktiviertBis * 1000));
}

/** Zeiten eines offiziellen oder eigenen Termins; `null`, wenn kein Vorkommen bleibt. */
function wanduhrzeit(
  entry: OfficialPlanEntry | CustomPlanEntry,
  { von, bis, jetzt }: IcsEingabe,
): Wanduhrzeit | null {
  const einmalig = entry.kind === 'eigen' && !entry.wiederkehrend && entry.gueltigVon !== null;
  let tage: string[];
  if (einmalig) {
    const datum = isoDatumVon(new Date(entry.gueltigVon! * 1000));
    tage = datum >= von && datum <= bis ? [datum] : [];
  } else {
    tage = vorkommen(entry, von, bis);
  }

  const ausgenommen = ausgenommenerTag(entry, Math.floor(jetzt.getTime() / 1000));
  if (!tage.some((tag) => tag !== ausgenommen)) return null;

  const beginnMin = entry.timeBeginMin;
  return {
    art: 'wanduhr',
    einmalig,
    tage,
    ausgenommen: ausgenommen !== null && tage.includes(ausgenommen) ? ausgenommen : null,
    beginnMin,
    // Ein Ende vor dem Beginn (auch 00:00) liegt am Folgetag.
    endeMin: entry.timeEndMin < beginnMin ? entry.timeEndMin + 1440 : entry.timeEndMin,
  };
}

function pruefungszeit(entry: PruefungPlanEntry, { von, bis, jetzt }: IcsEingabe): Zeitpunkt | null {
  const beginn = new Date(entry.beginn);
  const datum = isoDatumVon(beginn);
  if (datum < von || datum > bis) return null;
  if (datum === ausgenommenerTag(entry, Math.floor(jetzt.getTime() / 1000))) return null;
  const ende = new Date(entry.ende);
  return { art: 'zeitpunkt', beginn, ende: ende > beginn ? ende : beginn };
}

function angaben(
  entry: PlanEntry,
  { namen, texte }: IcsEingabe,
): Pick<Exporttermin, 'titel' | 'ort' | 'beschreibung'> {
  const offiziell = offiziellerTitel(entry);
  const name = eigenerNameVon(entry, namen) ?? offiziell;
  let titel = name;
  let ort: string | undefined;
  const beschreibung: string[] = [];

  if (entry.kind === 'pruefung') {
    titel = texte.pruefung(name);
    ort = entry.raeume.join(', ');
    beschreibung.push(texte.quelle);
  } else {
    if (entry.kind === 'offiziell') titel = texte.veranstaltung(name, entry.courseType);
    ort = entry.roomId;
    if (entry.lecturerName) beschreibung.push(texte.lehrperson(entry.lecturerName));
    if (name !== offiziell) beschreibung.push(texte.bezeichnung(offiziell));
  }
  return { titel, ort: ort || undefined, beschreibung: beschreibung.join('\n') || undefined };
}

/** Die Termine, die ein Export mit dieser Eingabe enthält. */
export function sammleTermine(eingabe: IcsEingabe): Exporttermin[] {
  const termine: Exporttermin[] = [];
  for (const entry of eingabe.entries) {
    if (!eingabe.arten[entry.kind] || entry.einblendung) continue;
    if (entry.deaktiviertBis === 'dauerhaft') continue;
    const zeit = entry.kind === 'pruefung' ? pruefungszeit(entry, eingabe) : wanduhrzeit(entry, eingabe);
    if (zeit !== null) termine.push({ id: entry.id, ...angaben(entry, eingabe), zeit });
  }
  return termine;
}

function zeitZeilen(zeit: Exporttermin['zeit']): string[] {
  if (zeit.art === 'zeitpunkt') {
    const zeilen = [`DTSTART:${utcStempel(zeit.beginn)}`];
    if (zeit.ende > zeit.beginn) zeilen.push(`DTEND:${utcStempel(zeit.ende)}`);
    return zeilen;
  }
  const { tage, beginnMin, endeMin, ausgenommen } = zeit;
  const erster = tage[0]!;
  const zeilen = [`DTSTART;TZID=${ZONE}:${ortszeit(erster, beginnMin)}`];
  if (endeMin > beginnMin) zeilen.push(`DTEND;TZID=${ZONE}:${ortszeit(erster, endeMin)}`);
  if (!zeit.einmalig) {
    // UNTIL ist bei DTSTART mit TZID in UTC anzugeben (RFC 5545, 3.3.10).
    zeilen.push(`RRULE:FREQ=WEEKLY;UNTIL=${utcStempel(berlinZuUtc(tage[tage.length - 1]!, beginnMin))}`);
    if (ausgenommen !== null) zeilen.push(`EXDATE;TZID=${ZONE}:${ortszeit(ausgenommen, beginnMin)}`);
  }
  return zeilen;
}

export function erzeugeIcs(eingabe: IcsEingabe): IcsDatei {
  const stempel = utcStempel(eingabe.jetzt);
  const termine = sammleTermine(eingabe);
  const ereignisse = termine.flatMap(({ id, titel, ort, beschreibung, zeit }) => [
    'BEGIN:VEVENT',
    `UID:${text(id)}@${UID_DOMAIN}`,
    `DTSTAMP:${stempel}`,
    ...zeitZeilen(zeit),
    `SUMMARY:${text(titel)}`,
    ...(ort ? [`LOCATION:${text(ort)}`] : []),
    ...(beschreibung ? [`DESCRIPTION:${text(beschreibung)}`] : []),
    'END:VEVENT',
  ]);

  const zeilen = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FSR FB4//FB4-App//DE',
    'CALSCALE:GREGORIAN',
    ...(termine.some((termin) => termin.zeit.art === 'wanduhr') ? VTIMEZONE : []),
    ...ereignisse,
    'END:VCALENDAR',
  ];
  return { text: zeilen.map((z) => `${falte(z)}\r\n`).join(''), anzahl: termine.length };
}
