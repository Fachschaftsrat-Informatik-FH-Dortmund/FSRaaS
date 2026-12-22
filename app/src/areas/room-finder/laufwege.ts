import { logDatenhinweis } from '@/errors/AppError';
import type { Laufweg } from './api';
import type { FreierRaum } from './freieRaeume';
import { normalisiereKennung } from './uebersicht';

// Nähe-Suche (Requirements „Fußweg als kürzester Weg im Laufwege-Graphen" und
// „Nähe-Suche nach Fußweg ordnen"): Die Laufwege bilden einen ungerichteten
// Nachbarschaftsgraphen mit Fußweg-Minuten; Knoten dürfen auch Treppenhäuser
// oder Gänge sein (Change `naechster-freier-raum`, design.md).

/** Auf Tausendstel, damit Gleitkommareste die Reihenfolge nicht verdrehen. */
const runde = (minuten: number) => Math.round(minuten * 1000) / 1000;

type Graph = Map<string, Map<string, number>>;

function baueGraph(wege: Laufweg[]): Graph {
  const graph: Graph = new Map();
  const nachbarn = (id: string) => {
    let n = graph.get(id);
    if (!n) graph.set(id, (n = new Map()));
    return n;
  };
  const verbinde = (von: string, nach: string, gewicht: number) => {
    const n = nachbarn(von);
    n.set(nach, Math.min(gewicht, n.get(nach) ?? Infinity));
  };

  let unbrauchbar = 0;
  for (const weg of wege) {
    const von = normalisiereKennung(weg.vonRoomId);
    const nach = normalisiereKennung(weg.nachRoomId);
    if (!von || !nach || !Number.isFinite(weg.gewicht) || weg.gewicht < 0) {
      unbrauchbar += 1;
      continue;
    }
    verbinde(von, nach, weg.gewicht);
    verbinde(nach, von, weg.gewicht);
  }
  if (unbrauchbar > 0) logDatenhinweis('raum.laufwege', 'unbrauchbarer Laufwege-Eintrag', unbrauchbar);
  return graph;
}

/**
 * Kleinste Summe der Gewichte von `referenz` zu jedem erreichbaren Knoten
 * (Dijkstra), Schlüssel in normalisierter Schreibweise. `null`, wenn zum
 * Referenzraum kein Laufweg erfasst ist.
 */
export function fussweg(wege: Laufweg[], referenz: string): Map<string, number> | null {
  const graph = baueGraph(wege);
  const start = normalisiereKennung(referenz);
  if (!graph.has(start)) return null;

  const fertig = new Map<string, number>();
  const offen = new Map<string, number>([[start, 0]]);
  while (offen.size > 0) {
    // Einige Dutzend Knoten: lineare Suche statt Prioritätswarteschlange.
    const [knoten, strecke] = [...offen].reduce((a, b) => (b[1] < a[1] ? b : a));
    offen.delete(knoten);
    fertig.set(knoten, strecke);
    for (const [nachbar, gewicht] of graph.get(knoten) ?? []) {
      if (fertig.has(nachbar)) continue;
      const neu = runde(strecke + gewicht);
      if (neu < (offen.get(nachbar) ?? Infinity)) offen.set(nachbar, neu);
    }
  }
  return fertig;
}

export interface NaherRaum extends FreierRaum {
  /** Fußweg in Minuten ab dem Referenzraum. */
  minuten: number;
  /** Teilt sich den kleinsten Fußweg aller erreichbaren freien Räume. */
  naechstgelegen: boolean;
  istReferenz: boolean;
}

export interface Naehe {
  /** Erreichbare freie Räume, nach Fußweg, dann nach Raumkennung. */
  raeume: NaherRaum[];
  /** Freie Räume ohne Verbindung zum Referenzraum. */
  ohneFussweg: number;
}

/**
 * Das Ergebnis der Freie-Raum-Suche nach Fußweg ab `referenz` geordnet;
 * `null`, wenn zum Referenzraum kein Laufweg erfasst ist. Besetzt-Meldungen
 * bleiben ohne Einfluss auf die Reihenfolge.
 */
export function nachFussweg(raeume: FreierRaum[], wege: Laufweg[], referenz: string): Naehe | null {
  const strecken = fussweg(wege, referenz);
  if (!strecken) return null;

  const start = normalisiereKennung(referenz);
  const erreichbar: NaherRaum[] = [];
  for (const raum of raeume) {
    const kennung = normalisiereKennung(raum.roomId);
    const minuten = strecken.get(kennung);
    if (minuten === undefined) continue;
    erreichbar.push({ ...raum, minuten, naechstgelegen: false, istReferenz: kennung === start });
  }
  erreichbar.sort((a, b) => a.minuten - b.minuten || a.roomId.localeCompare(b.roomId));
  const kleinster = erreichbar[0]?.minuten;
  for (const raum of erreichbar) raum.naechstgelegen = raum.minuten === kleinster;

  return { raeume: erreichbar, ohneFussweg: raeume.length - erreichbar.length };
}
