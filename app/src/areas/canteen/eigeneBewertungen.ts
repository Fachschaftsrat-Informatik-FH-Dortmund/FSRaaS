import { useSyncExternalStore } from 'react';

import type { components } from '@/api/generated/schema';
import { logError } from '@/errors/AppError';
import type { WarteschlangenEintrag } from '@/state/schreibwarteschlange';
import { readJson, removeKey, writeJson } from '@/storage/kv';

// Requirement „Gerätelokale Spiegelung der eigenen Bewertungen" (Capability
// `canteen-ratings`). Je Gericht die letzte eigene Bewertung des Kontos, dazu
// die Vormerkungen aus noch nicht übertragenen Aufträgen: So findet der
// Hintergrundabgleich eine offline vergebene Höchstbewertung, ohne die
// Warteschlange oder ein Konto zu kennen. Die Stufe 3 ist das Lieblingsgericht.

const KEY = 'eigeneBewertungen';
/** Früherer Stern-Merker; entfällt mit den Bewertungen. */
const ALTER_KEY = 'favoriteDishes';

export const ART_ABGEBEN = 'mensaBewertungAbgeben';
export const ART_AENDERN = 'mensaBewertungAendern';
export const ART_LOESCHEN = 'mensaBewertungLoeschen';
export const BEWERTUNGS_ARTEN = [ART_ABGEBEN, ART_AENDERN, ART_LOESCHEN] as const;

export type Stufe = 1 | 2 | 3;
export type EigeneBewertung = components['schemas']['Bewertung'];

export interface BewertungsAuftrag {
  kontoId: string;
  gerichtSchluessel: string;
  /** Gerichtsname für die Anzeige der Warteschlange. */
  name: string;
  /** Nicht beim Löschen. */
  stufe?: Stufe;
  /** Nur beim Ändern und Löschen. */
  bewertungId?: string;
  /** Nur beim Ändern: Zeitpunkt der ursprünglichen Abgabe. */
  abgegebenAm?: string;
}

export interface Spiegel {
  /** Konto, zu dem der Inhalt gehört. */
  kontoId: string | null;
  bewertungen: Record<string, EigeneBewertung>;
  /** Stufe aus wartenden Aufträgen; `null` = Löschung wartet. */
  vorgemerkt: Record<string, Stufe | null>;
}

const leer = (): Spiegel => ({ kontoId: null, bewertungen: {}, vorgemerkt: {} });

let stand: Spiegel = leer();
let geladen = false;
let altEntfernt = false;
let kette: Promise<unknown> = Promise.resolve();
const hoerer = new Set<() => void>();

function uebernehme(neu: Spiegel): void {
  stand = neu;
  geladen = true;
  hoerer.forEach((h) => h());
}

/** Alle Zugriffe nacheinander, damit keiner den anderen überschreibt. */
function nacheinander<T>(aufgabe: () => Promise<T>): Promise<T> {
  const ergebnis = kette.then(aufgabe);
  kette = ergebnis.catch(() => undefined);
  return ergebnis;
}

async function lade(): Promise<Spiegel> {
  if (!altEntfernt) {
    altEntfernt = true;
    await removeKey(ALTER_KEY).catch((error: unknown) => logError('mensa.altMerker', error));
  }
  return { ...leer(), ...(await readJson<Partial<Spiegel>>(KEY, {})) };
}

function aendere(wandle: (alt: Spiegel) => Spiegel): Promise<void> {
  return nacheinander(async () => {
    const alt = await lade();
    const neu = wandle(alt);
    uebernehme(neu);
    if (neu !== alt) await writeJson(KEY, neu);
  });
}

export function leseSpiegel(): Promise<Spiegel> {
  return nacheinander(lade);
}

/** Inhalt eines anderen Kontos nie weiterführen. */
function fuerKonto(alt: Spiegel, kontoId: string): Spiegel {
  if (alt.kontoId === kontoId) return alt;
  return alt.kontoId === null ? { ...alt, kontoId } : { ...leer(), kontoId };
}

export function wechsleKonto(kontoId: string): Promise<void> {
  return aendere((alt) => (alt.kontoId === null || alt.kontoId === kontoId ? alt : leer()));
}

export function ersetzeDurchServerstand(kontoId: string, liste: EigeneBewertung[]): Promise<void> {
  return aendere((alt) => ({
    ...fuerKonto(alt, kontoId),
    bewertungen: Object.fromEntries(liste.map((b) => [b.gerichtSchluessel, b])),
  }));
}

export function trageEin(kontoId: string, bewertung: EigeneBewertung): Promise<void> {
  return aendere((alt) => {
    const basis = fuerKonto(alt, kontoId);
    return { ...basis, bewertungen: { ...basis.bewertungen, [bewertung.gerichtSchluessel]: bewertung } };
  });
}

export function entferne(gerichtSchluessel: string): Promise<void> {
  return aendere((alt) => {
    const bewertungen = { ...alt.bewertungen };
    delete bewertungen[gerichtSchluessel];
    return { ...alt, bewertungen };
  });
}

export function loescheSpiegel(): Promise<void> {
  return nacheinander(async () => {
    uebernehme(leer());
    await removeKey(KEY);
  });
}

const offen = (e: WarteschlangenEintrag) => e.zustand !== 'fehlgeschlagen';
const nutzdaten = (e: WarteschlangenEintrag) => e.auftrag.nutzdaten as BewertungsAuftrag;

/** Schreibt die Vormerkungen aus den wartenden und laufenden Aufträgen neu. */
export function vormerke(eintraege: WarteschlangenEintrag[]): Promise<void> {
  return aendere((alt) => {
    const kontoId = alt.kontoId ?? (eintraege.find(offen) ? nutzdaten(eintraege.find(offen)!).kontoId : null);
    const vorgemerkt: Record<string, Stufe | null> = {};
    for (const e of eintraege) {
      const n = nutzdaten(e);
      if (!offen(e) || n.kontoId !== kontoId) continue;
      vorgemerkt[n.gerichtSchluessel] = e.art === ART_LOESCHEN ? null : n.stufe!;
    }
    if (JSON.stringify(vorgemerkt) === JSON.stringify(alt.vorgemerkt)) return alt;
    return { ...alt, kontoId, vorgemerkt };
  });
}

/**
 * Wirksamer Stand: Spiegelung, überlagert mit den wartenden und laufenden
 * Aufträgen. Fehlgeschlagene zählen nicht. Ohne `kontoId` (Sitzung abgelaufen)
 * gilt, was das Gerät führt.
 */
export function wirksameBewertungen(
  spiegel: Spiegel,
  eintraege: WarteschlangenEintrag[],
  kontoId: string | undefined,
): Record<string, EigeneBewertung> {
  const fremd = kontoId !== undefined && spiegel.kontoId !== null && spiegel.kontoId !== kontoId;
  const ergebnis: Record<string, EigeneBewertung> = fremd ? {} : { ...spiegel.bewertungen };
  for (const e of eintraege) {
    const n = nutzdaten(e);
    if (!offen(e) || (kontoId !== undefined && n.kontoId !== kontoId)) continue;
    const s = n.gerichtSchluessel;
    if (e.art === ART_LOESCHEN) delete ergebnis[s];
    else {
      const id = e.art === ART_ABGEBEN ? e.auftrag.id : n.bewertungId!;
      const abgegebenAm = e.art === ART_ABGEBEN ? e.auftrag.eingereihtAm : n.abgegebenAm!;
      ergebnis[s] = { id, gerichtSchluessel: s, stufe: n.stufe!, abgegebenAm };
    }
  }
  return ergebnis;
}

/** Lieblingsgerichte (eigene Stufe 3) für den Hintergrundabgleich. */
export async function readFavorites(): Promise<string[]> {
  const { bewertungen, vorgemerkt } = await leseSpiegel();
  const schluessel = new Set([...Object.keys(bewertungen), ...Object.keys(vorgemerkt)]);
  return [...schluessel].filter((s) =>
    (s in vorgemerkt ? vorgemerkt[s] : bewertungen[s]?.stufe) === 3);
}

function abonniere(cb: () => void): () => void {
  hoerer.add(cb);
  if (!geladen) {
    leseSpiegel()
      .then((s) => {
        if (!geladen) uebernehme(s);
      })
      .catch((error: unknown) => logError('mensa.spiegel', error));
  }
  return () => {
    hoerer.delete(cb);
  };
}

/** Reaktiver Stand der Spiegelung. */
export function useSpiegel(): Spiegel {
  return useSyncExternalStore(abonniere, () => stand);
}

/** Nur für Tests: Modulzustand zurücksetzen. */
export function __resetSpiegelFuerTest(): void {
  stand = leer();
  geladen = false;
  altEntfernt = false;
  hoerer.clear();
}
