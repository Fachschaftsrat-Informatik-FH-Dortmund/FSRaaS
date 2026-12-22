import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';

import type { components } from '@/api/generated/schema';
import { gcTime, staleTime } from '@/cache/ttl';
import { unwrap } from '@/net/client';
import { geschuetzteApi } from '@/net/geschuetzt';
import { farbeFuerVeranstaltung } from './farbe';
import type { PlanEntry, PruefungPlanEntry } from './typen';
import { isoDatumVon } from './wochenansicht';
import { wochentagVonDatum } from './wochenrechnung';

// Prüfungsauswahl (Requirements „Auswahl aus dem offiziellen Prüfungsplan" und
// „Benachrichtigung bei Prüfungsplan-Aktualisierung"): Zugriff auf den
// Prüfungsbestand des eigenen Backends und die reinen Funktionen dazu. Die
// Auswahl selbst bleibt im lokalen Plan (`planStore.ts`); an das Backend geht
// keine Angabe darüber.
//
// Zeitangaben werden wie in der Raumsuche über die Ortszeit des Geräts
// gelesen (`new Date(iso)`).

export type Pruefungstermin = components['schemas']['Pruefungstermin'];
export type Vollstaendigkeit = components['schemas']['Pruefungsbestandsvollstaendigkeit'];

export interface Pruefungsbestand {
  pruefungen: Pruefungstermin[];
  vollstaendigkeit: Vollstaendigkeit;
  standAlter: components['schemas']['StandAlter'];
}

/** Fehlercode des Backends, solange noch kein Bestand abgeleitet wurde. */
export const CODE_KEIN_BESTAND = 'pruefungsbestand_nicht_verfuegbar';

async function holeBestand(): Promise<Pruefungsbestand> {
  return unwrap(await geschuetzteApi.GET('/stundenplan/pruefungsplan'));
}

export function usePruefungsbestand() {
  return useQuery<Pruefungsbestand>({
    queryKey: ['pruefungsbestand', 'aktuell'],
    staleTime: staleTime('pruefungsbestand'),
    gcTime: gcTime('pruefungsbestand'),
    queryFn: holeBestand,
  });
}

/** Zeitpunkt der letzten Änderung des Prüfungsbestands; `null` vor der ersten Ableitung. */
export function usePruefungsplanStand() {
  return useQuery<string | null>({
    queryKey: ['pruefungsplanStand'],
    staleTime: staleTime('pruefungsplanStand'),
    gcTime: gcTime('pruefungsplanStand'),
    refetchInterval: staleTime('pruefungsplanStand'),
    queryFn: async () => unwrap(await geschuetzteApi.GET('/stundenplan/pruefungsplan/stand')).geaendertAm,
  });
}

/**
 * Der Bestand zum Abgleich mit einem geänderten Stand: eigener Schlüssel je
 * Stand und immer neu geladen. Gültig ist nur, was nach dem Einhängen geholt
 * wurde (`isFetchedAfterMount`), nie ein älterer Zwischenspeicher. Darum
 * `staleTime: 0`: `refetchOnMount` greift nicht, wenn der Stand erst nach dem
 * Einhängen bekannt wird und der Schlüssel dann wechselt — ein persistierter
 * Bestand hielte den offenen Hinweis sonst nach einem Neustart zurück.
 */
export function usePruefungsbestandZumStand(stand: string | null) {
  return useQuery<Pruefungsbestand>({
    queryKey: ['pruefungsbestand', 'abgleich', stand],
    enabled: stand !== null,
    staleTime: 0,
    gcTime: gcTime('pruefungsbestand'),
    refetchOnMount: 'always',
    queryFn: holeBestand,
  });
}

/** Vergleichsform einer Bezeichnung: NFC, klein, Leerraum zusammengefasst. */
export function normalisiereBezeichnung(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Treffer, in deren Bezeichnung oder Modulnummer alle Wörter der Eingabe vorkommen. */
export function suchePruefungen(pruefungen: readonly Pruefungstermin[], eingabe: string): Pruefungstermin[] {
  const woerter = normalisiereBezeichnung(eingabe).split(' ').filter(Boolean);
  return pruefungen.filter((p) => {
    const text = normalisiereBezeichnung(`${p.bezeichnung} ${p.modulnummer ?? ''}`);
    return woerter.every((w) => text.includes(w));
  });
}

/**
 * Prüfungen zu den Veranstaltungen des Plans: Modulnummer gegen die `courseId`
 * der offiziellen Einträge — nach INT-002 dieselbe Modulnummer des
 * Fachbereichs wie im Raumplan (Capability `integrations`).
 */
export function pruefungenZuVeranstaltungen(
  pruefungen: readonly Pruefungstermin[],
  entries: readonly PlanEntry[],
): Pruefungstermin[] {
  const nummern = new Set(entries.flatMap((e) => (e.kind === 'offiziell' && e.courseId.trim() ? [e.courseId.trim()] : [])));
  return pruefungen.filter((p) => p.modulnummer != null && nummern.has(p.modulnummer));
}

function minuten(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

/** Die Angaben eines Planeintrags, die aus dem Prüfungstermin selbst folgen. */
export function angabenAus(p: Pruefungstermin) {
  const beginn = new Date(p.beginn);
  const ende = new Date(p.ende);
  // Mittag des Tages, wie bei einmaligen eigenen Terminen (`TerminEditorScreen`).
  const tag = Math.floor(new Date(beginn.getFullYear(), beginn.getMonth(), beginn.getDate(), 12).getTime() / 1000);
  return {
    bezeichnung: p.bezeichnung,
    modulnummer: p.modulnummer ?? null,
    raeume: [...p.raeume],
    beginn: p.beginn,
    ende: p.ende,
    weekday: wochentagVonDatum(isoDatumVon(beginn)),
    timeBeginMin: minuten(beginn),
    timeEndMin: minuten(ende),
    gueltigVon: tag,
    gueltigBis: tag,
  };
}

export function neuePruefungsId(): string {
  return `pruefung-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function alsPlanEintrag(p: Pruefungstermin, id: string = neuePruefungsId()): PruefungPlanEntry {
  return {
    kind: 'pruefung',
    id,
    deaktiviertBis: null,
    color: farbeFuerVeranstaltung(p.modulnummer ?? p.bezeichnung),
    gruppenzugehoerig: true,
    abweichendeGruppe: false,
    akzeptierteKonflikte: [],
    ...angabenAus(p),
  };
}

export function pruefungenImPlan(entries: readonly PlanEntry[]): PruefungPlanEntry[] {
  return entries.filter((e): e is PruefungPlanEntry => e.kind === 'pruefung');
}

/** Gleiche Prüfung: gleiche Modulnummer und normalisierte Bezeichnung. */
function gleichePruefung(a: PruefungPlanEntry, b: Pruefungstermin): boolean {
  return (
    a.modulnummer === (b.modulnummer ?? null) &&
    normalisiereBezeichnung(a.bezeichnung) === normalisiereBezeichnung(b.bezeichnung)
  );
}

function zeitgleich(a: PruefungPlanEntry, b: Pruefungstermin): boolean {
  return Date.parse(a.beginn) === Date.parse(b.beginn) && Date.parse(a.ende) === Date.parse(b.ende);
}

function gleicheRaeume(a: readonly string[], b: readonly string[]): boolean {
  const sortiert = (r: readonly string[]) => JSON.stringify([...r].sort());
  return sortiert(a) === sortiert(b);
}

function unveraendert(a: PruefungPlanEntry, b: Pruefungstermin): boolean {
  return gleichePruefung(a, b) && zeitgleich(a, b) && gleicheRaeume(a.raeume, b.raeume);
}

/** Der Planeintrag, der genau diese Prüfung zu dieser Zeit führt. */
export function istImPlan(entries: readonly PlanEntry[], p: Pruefungstermin): PruefungPlanEntry | undefined {
  return pruefungenImPlan(entries).find((e) => gleichePruefung(e, p) && zeitgleich(e, p));
}

export function istKuenftig(e: PruefungPlanEntry, jetzt: Date): boolean {
  return Date.parse(e.ende) > jetzt.getTime();
}

export type Abweichung =
  | { art: 'geaendert'; eintrag: PruefungPlanEntry; neu: Pruefungstermin }
  | { art: 'entfallen'; eintrag: PruefungPlanEntry }
  | { art: 'mehrdeutig'; eintrag: PruefungPlanEntry; kandidaten: Pruefungstermin[] };

/**
 * Requirement „Benachrichtigung bei Prüfungsplan-Aktualisierung": hält die
 * künftigen Prüfungen des Plans gegen den Bestand. Ändert selbst nichts.
 */
export function abgleiche(
  entries: readonly PlanEntry[],
  bestand: readonly Pruefungstermin[],
  jetzt: Date,
): Abweichung[] {
  const eigene = pruefungenImPlan(entries);
  return eigene
    .filter((e) => istKuenftig(e, jetzt))
    .flatMap((eintrag): Abweichung[] => {
      if (bestand.some((p) => unveraendert(eintrag, p))) return [];
      // Ein Termin, den ein anderer Eintrag genau belegt, ersetzt diesen nicht.
      const kandidaten = bestand.filter(
        (p) => gleichePruefung(eintrag, p) && !eigene.some((a) => a !== eintrag && unveraendert(a, p)),
      );
      const gleicheZeit = kandidaten.filter((p) => zeitgleich(eintrag, p));
      const [neu, ...weitere] = gleicheZeit.length > 0 ? gleicheZeit : kandidaten;
      if (!neu) return [{ art: 'entfallen', eintrag }];
      if (weitere.length > 0) return [{ art: 'mehrdeutig', eintrag, kandidaten }];
      return [{ art: 'geaendert', eintrag, neu }];
    });
}

const zwei = (n: number) => String(n).padStart(2, '0');

/** „Mo 08.02.2027, 09:00–11:00" in Ortszeit. */
export function zeitAngabe(t: TFunction, beginn: string, ende: string): string {
  const b = new Date(beginn);
  const e = new Date(ende);
  const uhr = (d: Date) => `${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
  const tag = t(`schedule.weekday.${wochentagVonDatum(isoDatumVon(b))}`);
  return `${tag} ${zwei(b.getDate())}.${zwei(b.getMonth() + 1)}.${b.getFullYear()}, ${uhr(b)}–${uhr(e)}`;
}

export function raumAngabe(t: TFunction, raeume: readonly string[]): string {
  return raeume.length > 0 ? raeume.join(', ') : t('schedule.pruefungen.raumFehlt');
}
