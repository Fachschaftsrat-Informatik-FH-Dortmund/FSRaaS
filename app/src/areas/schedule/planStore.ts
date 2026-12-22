import { useCallback, useSyncExternalStore } from 'react';

import { logError } from '@/errors/AppError';
import { readJson, readRaw, writeJson } from '@/storage/kv';
import { bestaetigeSicherung, sichere, verwerfeSicherung, type Fund, type Gesichert } from './planSicherung';
import type { PlanEntry, Weekday } from './typen';
import { isoDatumVon } from './wochenansicht';
import { wochentagVonDatum } from './wochenrechnung';

// DATA-F-010: der persönliche Stundenplan (`PlanEntry[]`) wird ausschließlich
// lokal gespeichert. Anlegen, Ändern, Löschen, Deaktivieren (Requirement
// „Deaktivieren eines Termins") und Farbe setzen (SCHED-F-247). Reaktiver
// Modul-Speicher wie `canteen/selection.ts`.
//
// DATA-F-020 (ausdrücklich verworfenes Altverhalten der Flutter-App, siehe
// `openspec/specs/data-and-storage/spec.md`): Ein inkonsistenter gespeicherter
// Bestand wird NICHT kommentarlos gelöscht. Jeder Eintrag wird einzeln
// geprüft; ein Eintrag, der nicht dem erwarteten Schema entspricht, wird
// protokolliert und übersprungen, der lesbare Rest bleibt erhalten. Nicht
// Lesbares wird vor dem ersten Schreiben gesichert (`planSicherung.ts`), und der
// Hook weist es aus, damit die Wochenansicht darauf hinweisen kann (SEC-F-060).

const KEY = 'scheduleEntries';

const WEEKDAYS: readonly Weekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Prüft das Feld `akzeptierteKonflikte` (`typen.ts`): eine Liste von
 * Gegenpart-Kennungen. Ein Eintrag, dessen Feld nicht lesbar ist, fällt damit
 * durch `istGueltigerEintrag` und wird von `bereinige` einzeln übersprungen —
 * der übrige Bestand bleibt erhalten (DATA-F-020).
 */
function istKennungsliste(x: unknown): x is string[] {
  return Array.isArray(x) && x.every((k) => typeof k === 'string');
}

function istZeitpunkt(x: unknown): boolean {
  return typeof x === 'string' && !Number.isNaN(Date.parse(x));
}

function istGueltigeDeaktiviertBis(x: unknown): boolean {
  return x === null || x === 'dauerhaft' || typeof x === 'number';
}

function istGueltigeBasis(e: Record<string, unknown>): boolean {
  return (
    typeof e.id === 'string' &&
    e.id !== '' &&
    istGueltigeDeaktiviertBis(e.deaktiviertBis) &&
    typeof e.color === 'string' &&
    typeof e.weekday === 'string' &&
    WEEKDAYS.includes(e.weekday as Weekday) &&
    typeof e.timeBeginMin === 'number' &&
    typeof e.timeEndMin === 'number' &&
    typeof e.gruppenzugehoerig === 'boolean' &&
    typeof e.abweichendeGruppe === 'boolean' &&
    istKennungsliste(e.akzeptierteKonflikte) &&
    // Requirement „Anpinnen eines Termins": optional, fehlt bei Altbeständen.
    (e.angepinnt === undefined || typeof e.angepinnt === 'boolean') &&
    (e.gueltigVon === null || typeof e.gueltigVon === 'number') &&
    (e.gueltigBis === null || typeof e.gueltigBis === 'number')
  );
}

/** Prüft einen einzelnen rohen Eintrag gegen das `PlanEntry`-Schema (`typen.ts`). */
function istGueltigerEintrag(x: unknown): x is PlanEntry {
  if (typeof x !== 'object' || x === null) return false;
  const e = x as Record<string, unknown>;
  if (!istGueltigeBasis(e)) return false;

  if (e.kind === 'offiziell') {
    return (
      typeof e.courseId === 'string' &&
      typeof e.name === 'string' &&
      typeof e.courseType === 'string' &&
      typeof e.lecturerName === 'string' &&
      typeof e.studentSet === 'string' &&
      typeof e.roomId === 'string'
    );
  }
  if (e.kind === 'eigen') {
    // SCHED-F-730: wöchentlich wiederkehrend oder einmalig an einem Datum.
    return typeof e.title === 'string' && typeof e.wiederkehrend === 'boolean';
  }
  if (e.kind === 'pruefung') {
    return (
      typeof e.bezeichnung === 'string' &&
      (e.modulnummer === null || typeof e.modulnummer === 'string') &&
      istKennungsliste(e.raeume) &&
      istZeitpunkt(e.beginn) &&
      istZeitpunkt(e.ende)
    );
  }
  return false;
}

/**
 * Requirement „Wiederkehrend oder einmalig bei eigenen Terminen": Bei einem
 * einmaligen Eintrag folgt der Wochentag aus seinem Datum (lokale Zeitzone) —
 * sonst widerspricht er dem Gültigkeitszeitraum, und der Termin erscheint in
 * keiner Woche. Bei einem wiederkehrenden Eintrag gilt der übergebene
 * Wochentag. Nur für eigene Termine; offizielle behalten immer ihren Wochentag.
 */
export function wochentagEigenerTermin(
  wiederkehrend: boolean,
  datum: number | null,
  wochentag: Weekday,
): Weekday {
  if (wiederkehrend || datum === null) return wochentag;
  return wochentagVonDatum(isoDatumVon(new Date(datum * 1000)));
}

/**
 * Korrigiert gespeicherte einmalige eigene Termine, deren Wochentag dem Datum
 * widerspricht: Das Datum gewinnt, kein Eintrag entfällt (DATA-F-020). Ohne
 * eindeutiges Datum (kein Zeitraum von genau einem Tag) bleibt der Eintrag,
 * wie er ist.
 */
function mitWochentagAusDatum(entry: PlanEntry): PlanEntry {
  if (entry.kind !== 'eigen' || entry.gueltigVon !== entry.gueltigBis) return entry;
  const weekday = wochentagEigenerTermin(entry.wiederkehrend, entry.gueltigVon, entry.weekday);
  return weekday === entry.weekday ? entry : { ...entry, weekday };
}

interface Bereinigt {
  entries: PlanEntry[];
  verworfen: number;
}

/** DATA-F-020: verwirft nur ungültige Einzeleinträge, nie den gesamten Bestand kommentarlos. */
function bereinige(roh: unknown): Bereinigt {
  if (roh === undefined || roh === null) return { entries: [], verworfen: 0 };
  if (!Array.isArray(roh)) {
    logError('planStore.load.keineListe', new Error('gespeicherter Bestand ist keine Liste'));
    return { entries: [], verworfen: 0 };
  }

  const entries: PlanEntry[] = [];
  let verworfen = 0;
  for (const roheintrag of roh) {
    if (istGueltigerEintrag(roheintrag)) {
      entries.push(mitWochentagAusDatum(roheintrag));
    } else {
      verworfen++;
      logError('planStore.load.ungueltigerEintrag', new Error('Eintrag entspricht nicht dem PlanEntry-Schema'));
    }
  }
  return { entries, verworfen };
}

let snapshot: PlanEntry[] = [];
let offeneAnzahl = 0;
let ganzUnlesbar = false;
let geladen = false;
let ladeGestartet = false;
let ladenGescheitert = false;
let sicherung: Promise<void> | null = null;
/** Schreibvorgänge laufen nacheinander, jeder erst nach der Sicherung. */
let schreibKette: Promise<unknown> = Promise.resolve();
const hoerer = new Set<() => void>();

function melden() {
  for (const h of hoerer) h();
}

/** Roher Text als Wert; `undefined` = nichts gespeichert oder kein JSON. */
function alsWert(roh: string | null): unknown {
  if (roh === null) return undefined;
  try {
    return JSON.parse(roh) as unknown;
  } catch (error) {
    logError('planStore.load.keinJson', error);
    return undefined;
  }
}

/** Was im gespeicherten Text ein Schreibvorgang vernichten würde. */
function nichtLesbares(roh: string | null): Fund[] {
  if (roh === null) return [];
  const wert = alsWert(roh);
  if (ladenGescheitert || wert === undefined || (wert !== null && !Array.isArray(wert))) {
    return [{ roh, ganzerBestand: true }];
  }
  return (wert ?? [])
    .filter((e) => !istGueltigerEintrag(e))
    .map((e) => ({ roh: JSON.stringify(e), ganzerBestand: false }));
}

function uebernimmOffene(liste: readonly Gesichert[]) {
  const offen = liste.filter((g) => !g.bestaetigt);
  offeneAnzahl = offen.length;
  ganzUnlesbar = offen.some((g) => g.ganzerBestand);
}

/** Einmal je Lauf; nach einem Fehlschlag versucht es der nächste Aufruf erneut. */
function bestandSichern(): Promise<void> {
  sicherung ??= readRaw(KEY)
    .then((roh) => sichere(nichtLesbares(roh)))
    .then(uebernimmOffene)
    .catch((error) => {
      sicherung = null;
      throw error;
    });
  return sicherung;
}

async function laden(): Promise<void> {
  try {
    const ergebnis = bereinige(alsWert(await readRaw(KEY)));
    snapshot = ergebnis.entries;
    offeneAnzahl = ergebnis.verworfen;
  } catch (error) {
    ladenGescheitert = true;
    logError('planStore.load', error);
  }
  try {
    await bestandSichern();
  } catch (error) {
    logError('planStore.sicherung', error);
  }
}

function subscribe(cb: () => void): () => void {
  hoerer.add(cb);
  if (!ladeGestartet) {
    ladeGestartet = true;
    void laden().finally(() => {
      geladen = true;
      melden();
    });
  }
  return () => {
    hoerer.delete(cb);
  };
}

function anhaengen(schritt: () => Promise<void>) {
  schreibKette = schreibKette.then(schritt).catch((error) => logError('planStore.save', error));
}

function schreiben(next: PlanEntry[], sicherungVerwerfen = false) {
  snapshot = next;
  geladen = true;
  melden();
  anhaengen(async () => {
    await bestandSichern();
    if (sicherungVerwerfen) {
      await verwerfeSicherung();
      uebernimmOffene([]);
      melden();
    }
    await writeJson(KEY, next);
  });
}

/** Requirement „Kein kommentarloses Löschen …": Hinweis für die gesicherten Einträge abweisen. */
function sicherungBestaetigen() {
  uebernimmOffene([]);
  melden();
  anhaengen(bestaetigeSicherung);
}

export function readScheduleEntries(): Promise<PlanEntry[]> {
  return schreibKette.then(() => readJson<unknown>(KEY, [])).then((roh) => bereinige(roh).entries);
}

/**
 * SCHED-F-730: Gültigkeitszeitraum für einen einmaligen eigenen Eintrag
 * (`wiederkehrend: false`) — Beginn und Ende fallen auf dasselbe Datum
 * (Unix-Sekunden, wie `gueltigVon`/`gueltigBis` in `typen.ts`). Reine
 * Hilfsfunktion, kein eigener Zustand; der Bedienweg zum Anlegen folgt in
 * einer späteren Etappe.
 */
export function einmaligerGueltigkeitszeitraum(datum: number): { gueltigVon: number; gueltigBis: number } {
  return { gueltigVon: datum, gueltigBis: datum };
}

/**
 * Requirement „Gültigkeitszeitraum je Eintrag änderbar" (design.md,
 * Entscheidung 8): `wiederkehrend` wird aus dem Zeitraum abgeleitet, statt
 * unabhängig davon geführt zu werden — sonst ließe sich ein als „einmalig"
 * geführter Eintrag über einen freien Zeitraum auf mehrere Wochen spannen,
 * ohne dass das Kennzeichen mitzöge. Nur ein Zeitraum von genau einem Tag
 * (`gueltigVon === gueltigBis`, beide gesetzt) gilt als einmalig; ein
 * offener oder mehrtägiger Zeitraum gilt als wiederkehrend.
 */
export function wiederkehrendAusZeitraum(gueltigVon: number | null, gueltigBis: number | null): boolean {
  return !(gueltigVon !== null && gueltigVon === gueltigBis);
}

/** Nur für Tests: Modulzustand zurücksetzen. */
export function __resetScheduleEntriesForTest(): void {
  snapshot = [];
  offeneAnzahl = 0;
  ganzUnlesbar = false;
  geladen = false;
  ladeGestartet = false;
  ladenGescheitert = false;
  sicherung = null;
  schreibKette = Promise.resolve();
  hoerer.clear();
}

export function useScheduleEntries() {
  const entries = useSyncExternalStore(subscribe, () => snapshot);
  const loaded = useSyncExternalStore(subscribe, () => geladen);
  const verworfeneEintraegeAnzahl = useSyncExternalStore(subscribe, () => offeneAnzahl);
  const bestandUnlesbar = useSyncExternalStore(subscribe, () => ganzUnlesbar);

  const hinzufuegen = useCallback((entry: PlanEntry) => schreiben([...snapshot, entry]), []);

  const aktualisieren = useCallback((id: string, patch: Partial<PlanEntry>) => {
    schreiben(snapshot.map((e) => (e.id === id ? ({ ...e, ...patch } as PlanEntry) : e)));
  }, []);

  /**
   * Entfernt einen Termin und mit ihm die Nennungen auf ihn in den übrigen
   * Einträgen — sonst wüchsen Verweise ins Leere, und eine später an dieselbe
   * Stelle tretende, nie angenommene Kollision bliebe stumm (design.md,
   * Entscheidung 2). Aufräumen im Schreibpfad, keine Migration.
   */
  const entfernen = useCallback((id: string) => {
    schreiben(
      snapshot
        .filter((e) => e.id !== id)
        .map((e) =>
          e.akzeptierteKonflikte.includes(id)
            ? ({ ...e, akzeptierteKonflikte: e.akzeptierteKonflikte.filter((k) => k !== id) } as PlanEntry)
            : e,
        ),
    );
  }, []);

  /**
   * Requirement „Deaktivieren eines Termins": setzt oder nimmt die Deaktivierung
   * eines Termins zurück. `null` aktiviert ihn wieder, `'dauerhaft'` deaktiviert
   * ihn bis zur Rücknahme, eine Zahl (Unix-Sekunden) deaktiviert ihn bis zu
   * diesem Zeitpunkt (Reichweite „nur dieses Vorkommen",
   * `wochenrechnung.endeDesNaechstenVorkommens`). Verlustfrei: alle übrigen
   * Angaben des Eintrags bleiben unverändert.
   */
  const deaktivierungSetzen = useCallback((id: string, deaktiviertBis: null | 'dauerhaft' | number) => {
    schreiben(snapshot.map((e) => (e.id === id ? ({ ...e, deaktiviertBis } as PlanEntry) : e)));
  }, []);

  /**
   * SCHED-F-247: Farbe eines einzelnen Termins abweichend von der Vorbelegung
   * setzen. `farbeVonNutzer` hält fest, dass die Farbe von der Nutzerin stammt
   * — sie bleibt damit auch bei abgeschalteter Farbautomatik sichtbar
   * (Requirement „Farbwahl je Termin", `anzeigeFarbe` in `farbe.ts`).
   */
  const farbeSetzen = useCallback((id: string, color: string) => {
    schreiben(snapshot.map((e) => (e.id === id ? { ...e, color, farbeVonNutzer: true } : e)));
  }, []);

  /**
   * Requirement „Farbwahl je Termin", Szenario „Zurück zur Automatik": setzt
   * die automatisch vergebene Farbe wieder ein und vermerkt sie als nicht von
   * der Nutzerin gewählt. Ist die Automatik abgeschaltet, erscheint der Termin
   * danach in der neutralen Fläche.
   */
  const farbeAufAutomatikSetzen = useCallback((id: string, automatischeFarbe: string) => {
    schreiben(
      snapshot.map((e) => (e.id === id ? { ...e, color: automatischeFarbe, farbeVonNutzer: false } : e)),
    );
  }, []);

  /**
   * Requirement „Farbwahl je Termin", Szenario „Geltungsbereich erfragen":
   * setzt die Farbe für alle offiziellen Planeinträge desselben Moduls —
   * derselbe Gruppierungsschlüssel wie in `kursbaum.ts` (`courseId`,
   * ersatzweise `name`). Eigene Termine kennen kein Modul und sind hier nie
   * betroffen.
   */
  const farbeFuerModulSetzen = useCallback((courseId: string, name: string, color: string) => {
    const basis = courseId.trim() !== '' ? courseId : name;
    schreiben(
      snapshot.map((e) => {
        if (e.kind !== 'offiziell') return e;
        const eBasis = e.courseId.trim() !== '' ? e.courseId : e.name;
        return eBasis === basis ? { ...e, color, farbeVonNutzer: true } : e;
      }),
    );
  }, []);

  /**
   * Requirement „Bewusste Übernahme trotz Konflikt": hält die Annahme einer
   * Kollision am **Paar** fest, indem beide Termine einander nennen. Eine
   * einseitige Eintragung gilt als nicht angenommen und erzeugt weiterhin einen
   * Hinweis (`konflikt.ts`). Kollidiert ein Termin mit mehreren, wird die
   * Annahme je Paar einzeln über einen eigenen Aufruf festgehalten.
   */
  const konfliktAnnehmen = useCallback((idA: string, idB: string) => {
    if (idA === idB) return;
    const beide = [idA, idB];
    if (!beide.every((id) => snapshot.some((e) => e.id === id))) return;
    schreiben(
      snapshot.map((e) => {
        const gegenpart = e.id === idA ? idB : e.id === idB ? idA : null;
        if (gegenpart === null || e.akzeptierteKonflikte.includes(gegenpart)) return e;
        return { ...e, akzeptierteKonflikte: [...e.akzeptierteKonflikte, gegenpart] } as PlanEntry;
      }),
    );
  }, []);

  /**
   * Requirement „Nutzeraktion „Stundenplan leeren"": entfernt die offiziellen
   * Termine, lässt selbst angelegte (`kind: 'eigen'`) stehen, sofern
   * `eigeneMitentfernen` nicht ausdrücklich zustimmt — sie sind Handarbeit und
   * im FBWS nicht wiederbeschaffbar, anders als die offiziellen. Übernommene
   * Prüfungen gehen mit: Sie lassen sich aus dem Prüfungsbestand neu übernehmen.
   */
  const clear = useCallback((eigeneMitentfernen: boolean = false) => {
    // Die Sicherung kann eigene Termine enthalten und geht nur mit ihnen.
    schreiben(eigeneMitentfernen ? [] : snapshot.filter((e) => e.kind === 'eigen'), eigeneMitentfernen);
  }, []);

  /**
   * Requirement „Ausdrückliches Sichern der Planung": übernimmt die im
   * Planungsmodus gesammelten Entscheidungen in **einem** Schreibvorgang —
   * neue Einträge, Löschungen abgewählter bestehender Einträge und
   * Aktualisierungen (z. B. eine im Planungsmodus akzeptierte Kollision mit
   * einem bereits gespeicherten Termin) wirken gemeinsam, nicht schrittweise.
   */
  const mehrereUebernehmen = useCallback(
    (
      hinzuzufuegen: readonly PlanEntry[],
      zuEntfernendeIds: readonly string[],
      aktualisierungen: readonly { id: string; patch: Partial<PlanEntry> }[] = [],
    ) => {
      const patchesJeId = new Map(aktualisierungen.map((a) => [a.id, a.patch]));
      const rest = snapshot
        .filter((e) => !zuEntfernendeIds.includes(e.id))
        .map((e) => {
          const patch = patchesJeId.get(e.id);
          return patch ? ({ ...e, ...patch } as PlanEntry) : e;
        });
      schreiben([...rest, ...hinzuzufuegen]);
    },
    [],
  );

  return {
    entries,
    loaded,
    verworfeneEintraegeAnzahl,
    bestandUnlesbar,
    sicherungBestaetigen,
    hinzufuegen,
    aktualisieren,
    entfernen,
    deaktivierungSetzen,
    farbeSetzen,
    farbeAufAutomatikSetzen,
    farbeFuerModulSetzen,
    konfliktAnnehmen,
    mehrereUebernehmen,
    clear,
  };
}
