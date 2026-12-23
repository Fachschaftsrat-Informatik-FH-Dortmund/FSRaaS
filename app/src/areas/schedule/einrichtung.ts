import { useCallback, useSyncExternalStore } from 'react';

import { logError } from '@/errors/AppError';
import { readJson, writeJson } from '@/storage/kv';

// Requirements „Auswahl der Endpunkte des Lehrangebots" und „Eingabe der
// Gruppenkennung von Hand": die einmalig gewählte Einrichtung des Stundenplans —
// beliebig viele Endpunkte des Lehrangebots (`endpunkte`, INT-001-Kurznamen,
// gleichrangig, kein Hauptendpunkt) und die Gruppenkennung (Muster
// `^[A-Z][0-9]+$` — Buchstabe und Zahl beide verpflichtend, SCHED-F-720).
// Rein gerätelokal (DATA-F-010). Reaktiver Modul-Speicher wie
// `canteen/selection.ts`, damit alle Stundenplan-Bildschirme denselben Stand
// teilen.
//
// Requirement „Gruppenkennung verpflichtend vor dem Planungsmodus": `null`
// steht nur noch für „noch nicht festgelegt" — beim ersten Durchlauf der
// Einrichtung und bei einem persönlichen Plan aus einer früheren Fassung der
// App. Es gibt keinen Bedienweg mehr, der eine gesetzte Kennung wieder auf
// `null` zurückführt; allein `clear()` (die Aktion „Stundenplan zurücksetzen")
// entfernt sie zusammen mit den Endpunkten.

const KEY = 'scheduleSetup';

/**
 * SCHED-F-040/F-720: verbindliches Muster einer Gruppenkennung — Buchstabe und
 * Zahl sind beide verpflichtend (entschieden 2026-09-06). Eine Eingabe ohne Zahl
 * wird zurückgewiesen.
 */
export const GRUPPENKENNUNG_MUSTER = /^[A-Z][0-9]+$/;

export interface Einrichtung {
  /** Requirement „Auswahl der Endpunkte des Lehrangebots": gewählte INT-001-Kurznamen (`sname`), gleichrangig. */
  endpunkte: string[];
  gruppenkennung: string | null;
}

const LEER: Einrichtung = {
  endpunkte: [],
  gruppenkennung: null,
};

let snapshot: Einrichtung = LEER;
let geladen = false;
let ladeGestartet = false;
const hoerer = new Set<() => void>();

function melden() {
  for (const h of hoerer) h();
}

/**
 * design.md Entscheidung 4: migriert einen gespeicherten Stand alter Gestalt
 * (`sname`/`grade`/`zusatzFachsemester`, vormals SCHED-F-020/F-640) auf
 * `endpunkte`. `grade` und `zusatzFachsemester` entfallen ersatzlos — ihre
 * Veranstaltungen sind über den Abruf mit `grade=*` ohnehin im Bestand. Ein
 * bereits in neuer Gestalt gespeicherter Stand (`endpunkte` vorhanden) wird
 * unverändert gelesen.
 */
function bereinige(v: unknown): Einrichtung {
  const roh = (v ?? {}) as Partial<Record<string, unknown>> & { endpunkte?: unknown; sname?: unknown };
  const alsStringOderNull = (x: unknown): string | null => (typeof x === 'string' && x !== '' ? x : null);
  const alsStringListe = (x: unknown): string[] =>
    Array.isArray(x) ? x.filter((e): e is string => typeof e === 'string') : [];

  const legacySname = alsStringOderNull(roh.sname);
  const endpunkte =
    'endpunkte' in roh ? alsStringListe(roh.endpunkte) : legacySname ? [legacySname] : [];

  return {
    endpunkte,
    gruppenkennung: alsStringOderNull(roh.gruppenkennung),
  };
}

function subscribe(cb: () => void): () => void {
  hoerer.add(cb);
  if (!ladeGestartet) {
    ladeGestartet = true;
    readJson<unknown>(KEY, LEER)
      .then((v) => {
        snapshot = bereinige(v);
      })
      .catch((error) => logError('einrichtung.load', error))
      .finally(() => {
        geladen = true;
        melden();
      });
  }
  return () => {
    hoerer.delete(cb);
  };
}

function schreiben(next: Einrichtung) {
  snapshot = next;
  geladen = true;
  melden();
  writeJson(KEY, next).catch((error) => logError('einrichtung.save', error));
}

export function readEinrichtung(): Promise<Einrichtung> {
  return readJson<unknown>(KEY, LEER).then(bereinige);
}

/** Nur für Tests: Modulzustand zurücksetzen. */
export function __resetEinrichtungForTest(): void {
  snapshot = LEER;
  geladen = false;
  ladeGestartet = false;
  hoerer.clear();
}

export function useEinrichtung() {
  const einrichtung = useSyncExternalStore(subscribe, () => snapshot);
  const loaded = useSyncExternalStore(subscribe, () => geladen);

  /** Requirement „Auswahl der Endpunkte des Lehrangebots": einen Endpunkt an- oder abwählen. */
  const endpunktUmschalten = useCallback((sname: string) => {
    const naechste = snapshot.endpunkte.includes(sname)
      ? snapshot.endpunkte.filter((e) => e !== sname)
      : [...snapshot.endpunkte, sname];
    schreiben({ ...snapshot, endpunkte: naechste });
  }, []);

  /**
   * SCHED-F-040 und Requirement „Gruppenkennung verpflichtend vor dem
   * Planungsmodus": Gruppenkennung setzen (großgeschrieben). Eine gesetzte
   * Kennung lässt sich nur durch eine andere ersetzen — eine leere Eingabe
   * bleibt bewusst wirkungslos, statt sie ersatzlos zu entfernen.
   */
  const setGruppenkennung = useCallback((wert: string) => {
    const bereinigt = wert.trim().toUpperCase();
    if (bereinigt === '') return;
    schreiben({ ...snapshot, gruppenkennung: bereinigt });
  }, []);

  const clear = useCallback(() => schreiben(LEER), []);

  return {
    einrichtung,
    loaded,
    endpunktUmschalten,
    setGruppenkennung,
    clear,
  };
}
