import { logError } from '@/errors/AppError';
import { readRaw, removeKey, writeJson } from '@/storage/kv';

// Requirement „Kein kommentarloses Löschen bei inkonsistentem Bestand"
// (Capability `data-and-storage`): Nicht lesbare Rohdaten des Stundenplans
// liegen gesondert, weil jeder Schreibvorgang den Hauptbestand ersetzt. Die
// Sicherung wird nur ergänzt.

const KEY = 'scheduleEntriesSicherung';

export interface Fund {
  roh: string;
  /** Der ganze Bestand war nicht lesbar, nicht nur ein Eintrag. */
  ganzerBestand: boolean;
}

export type Gesichert = Fund & { bestaetigt: boolean };

function istGesichert(x: unknown): x is Gesichert {
  const e = x as Partial<Gesichert> | null;
  return typeof e?.roh === 'string' && typeof e.ganzerBestand === 'boolean' && typeof e.bestaetigt === 'boolean';
}

/** Lesefehler werden weitergereicht: Ohne Kenntnis des Bestands darf niemand schreiben. */
export async function liesSicherung(): Promise<Gesichert[]> {
  const roh = await readRaw(KEY);
  if (roh === null) return [];
  try {
    const wert: unknown = JSON.parse(roh);
    if (Array.isArray(wert) && wert.every(istGesichert)) return wert;
  } catch (error) {
    logError('planSicherung.lesen', error);
  }
  // Selbst nicht lesbar: als Fund übernehmen, nie überschreiben.
  return [{ roh, ganzerBestand: true, bestaetigt: false }];
}

/** Ergänzt neue Funde (ohne Doppelte) und liefert die ganze Sicherung. */
export async function sichere(funde: readonly Fund[]): Promise<Gesichert[]> {
  const liste = await liesSicherung();
  const neu = funde.filter((f, i) => ![...liste, ...funde.slice(0, i)].some((g) => g.roh === f.roh));
  if (neu.length === 0) return liste;
  const ergaenzt = [...liste, ...neu.map((f) => ({ ...f, bestaetigt: false }))];
  await writeJson(KEY, ergaenzt);
  return ergaenzt;
}

export async function bestaetigeSicherung(): Promise<void> {
  const liste = await liesSicherung();
  if (liste.length > 0) await writeJson(KEY, liste.map((g) => ({ ...g, bestaetigt: true })));
}

export function verwerfeSicherung(): Promise<void> {
  return removeKey(KEY);
}
