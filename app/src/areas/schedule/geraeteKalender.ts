// Requirement „Kalenderexport in Gerätekalender": Zugriff auf den Kalender des
// Geräts. Gelesen werden nur die Liste der Kalender und die Einträge, deren
// Kennung diese App beim Anlegen selbst gespeichert hat — nie fremde Termine
// (Capability `security-and-privacy`, „Berechtigungen auf dem Gerät").

import {
  EntityTypes,
  ExpoCalendar,
  ExpoCalendarEvent,
  Frequency,
  getCalendars,
  requestCalendarPermissions,
} from 'expo-calendar';
import { Platform } from 'react-native';

import { logError } from '@/errors/AppError';
import { readJson, writeJson } from '@/storage/kv';
import type { Kalenderereignis } from './kalenderEreignisse';

const KEY = 'kalenderUebertragung';

export interface Zielkalender {
  id: string;
  name: string;
  /** Konto, zu dem der Kalender gehört. */
  konto: string | undefined;
}

/** Angelegter Eintrag samt Merkmalen, an denen er sich wiedererkennen lässt. */
interface Angelegt {
  id: string;
  titel: string;
  ort: string;
  beginn: string;
}

export interface Uebertragung {
  /** ISO-Zeitpunkt. */
  am: string;
  kalender: string;
  ereignisse: Angelegt[];
}

export interface Ergebnis {
  /** Einträge der vorherigen Übertragung: geändert, gelöscht oder nicht wiedergefunden. */
  nichtErsetzt: number;
}

/** Das Anlegen ist gescheitert, und `reste` Einträge ließen sich nicht zurücknehmen. */
export class UnvollstaendigeUebertragung extends Error {
  constructor(readonly reste: number) {
    super('unvollständige Übertragung');
  }
}

function istUebertragung(x: unknown): x is Uebertragung {
  const u = x as Uebertragung | null;
  return (
    typeof u === 'object' &&
    u !== null &&
    typeof u.am === 'string' &&
    typeof u.kalender === 'string' &&
    Array.isArray(u.ereignisse) &&
    u.ereignisse.every(
      (e) =>
        typeof e === 'object' &&
        e !== null &&
        [e.id, e.titel, e.ort, e.beginn].every((wert) => typeof wert === 'string'),
    )
  );
}

export async function letzteUebertragung(): Promise<Uebertragung | null> {
  const wert = await readJson<unknown>(KEY, null);
  if (wert === null) return null;
  if (istUebertragung(wert)) return wert;
  logError('schedule.kalender.stand', new Error('unlesbar'));
  return null;
}

/** Fragt die Berechtigung an; `false`, wenn sie nicht erteilt ist. */
export async function kalenderZugriff(): Promise<boolean> {
  try {
    return (await requestCalendarPermissions()).granted;
  } catch (error) {
    throw logError('schedule.kalender.zugriff', error);
  }
}

/** Die beschreibbaren Kalender des Geräts. */
export async function ladeZielkalender(): Promise<Zielkalender[]> {
  try {
    const kalender = await getCalendars(EntityTypes.EVENT);
    return kalender
      .filter((k) => k.allowsModifications)
      .map((k) => ({ id: k.id, name: k.title, konto: k.source?.name || undefined }));
  } catch (error) {
    throw logError('schedule.kalender.liste', error);
  }
}

/** Entfernt einen Eintrag, bei Serien alle Vorkommen. */
async function entferne(eintrag: ExpoCalendarEvent): Promise<void> {
  // iOS löscht ohne `futureEvents` nur das erste Vorkommen.
  await eintrag.getOccurrenceSync({ futureEvents: true }).delete();
}

/**
 * Legt einen Eintrag an und meldet ihn über `angelegt`, sobald er im Kalender steht.
 *
 * Android verlangt bei Serien `DURATION` statt `DTEND`; sonst gilt das Ende des
 * ersten Termins als Ende der Serie, und spätere Wochen fehlen. `expo-calendar`
 * 57 setzt `DURATION` nur bei Serien ohne Ende. Die Zahl der Wochen folgt dort
 * deshalb in einem zweiten Schritt.
 */
async function lege(
  kalender: ExpoCalendar,
  e: Kalenderereignis,
  angelegt: (eintrag: ExpoCalendarEvent) => void,
): Promise<void> {
  const woechentlich = { frequency: Frequency.WEEKLY, interval: 1 };
  const begrenzt = { ...woechentlich, occurrence: e.wochen };
  const zweistufig = Platform.OS === 'android' && e.wochen > 1;
  const eintrag = await kalender.createEvent({
    title: e.titel,
    startDate: e.beginn,
    endDate: e.ende,
    timeZone: e.zeitzone,
    endTimeZone: e.zeitzone,
    ...(e.ort ? { location: e.ort } : {}),
    ...(e.notizen ? { notes: e.notizen } : {}),
    ...(e.wochen > 1
      ? { recurrenceRule: zweistufig ? woechentlich : begrenzt }
      : {}),
  });
  angelegt(eintrag);
  if (zweistufig) await eintrag.update({ recurrenceRule: begrenzt });
}

/**
 * Entfernt die Einträge der vorherigen Übertragung und liefert, was stehen
 * bleibt. Ein Eintrag, der nicht mehr so aussieht wie angelegt, bleibt
 * unangetastet: Die Nutzerin hat ihn geändert, oder das System hat die Kennung
 * neu vergeben.
 */
async function entferneVorherige(
  alte: readonly Angelegt[],
): Promise<{ nichtErsetzt: number; erneutVersuchen: Angelegt[] }> {
  let nichtErsetzt = 0;
  const erneutVersuchen: Angelegt[] = [];
  for (const alt of alte) {
    let eintrag: ExpoCalendarEvent;
    try {
      eintrag = await ExpoCalendarEvent.get(alt.id);
    } catch (error) {
      // Gelöscht oder unter neuer Kennung abgelegt; beides lässt sich nicht unterscheiden.
      logError('schedule.kalender.wiederfinden', error);
      nichtErsetzt++;
      continue;
    }
    const unveraendert =
      eintrag.title === alt.titel &&
      (eintrag.location ?? '') === alt.ort &&
      new Date(eintrag.startDate).getTime() === Date.parse(alt.beginn);
    if (!unveraendert) {
      nichtErsetzt++;
      continue;
    }
    try {
      await entferne(eintrag);
    } catch (error) {
      logError('schedule.kalender.ersetzen', error);
      nichtErsetzt++;
      erneutVersuchen.push(alt);
    }
  }
  return { nichtErsetzt, erneutVersuchen };
}

/**
 * Legt alle Einträge an und entfernt danach auf Wunsch die der vorherigen
 * Übertragung. Scheitert das Anlegen, nimmt die Funktion das bereits Angelegte
 * zurück und wirft; die vorherige Übertragung bleibt dann unverändert.
 */
export async function uebertrage(
  ziel: Zielkalender,
  ereignisse: readonly Kalenderereignis[],
  { ersetzen, jetzt }: { ersetzen: boolean; jetzt: Date },
): Promise<Ergebnis> {
  const vorherige = ersetzen ? ((await letzteUebertragung())?.ereignisse ?? []) : [];
  const angelegt: ExpoCalendarEvent[] = [];
  const merkmale: Angelegt[] = [];
  const merke = (weitere: readonly Angelegt[]) =>
    writeJson<Uebertragung>(KEY, {
      am: jetzt.toISOString(),
      kalender: ziel.name,
      ereignisse: [...merkmale, ...weitere],
    });

  try {
    const kalender = await ExpoCalendar.get(ziel.id);
    for (const e of ereignisse) {
      await lege(kalender, e, (eintrag) => {
        angelegt.push(eintrag);
        merkmale.push({ id: eintrag.id, titel: e.titel, ort: e.ort ?? '', beginn: e.beginn.toISOString() });
      });
    }
    // Vor dem Entfernen festhalten: Bricht die App dabei ab, bleibt alles auffindbar.
    await merke(vorherige);
  } catch (error) {
    logError('schedule.kalender.anlegen', error);
    let reste = 0;
    for (const eintrag of angelegt) {
      try {
        await entferne(eintrag);
      } catch (folgefehler) {
        logError('schedule.kalender.zuruecknehmen', folgefehler);
        reste++;
      }
    }
    throw new UnvollstaendigeUebertragung(reste);
  }

  if (vorherige.length === 0) return { nichtErsetzt: 0 };
  const { nichtErsetzt, erneutVersuchen } = await entferneVorherige(vorherige);
  try {
    await merke(erneutVersuchen);
  } catch {
    // Von `writeJson` protokolliert. Die Einträge sind übertragen; beim nächsten
    // Ersetzen gelten die schon entfernten als nicht mehr auffindbar.
  }
  return { nichtErsetzt };
}
