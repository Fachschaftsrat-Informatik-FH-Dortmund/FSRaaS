import type { Link } from './api';

export interface LinkGruppe {
  /** Leer für Einträge ohne Gruppe. */
  gruppe: string;
  links: Link[];
}

/**
 * Nach Gruppe gegliedert, innerhalb der Gruppe nach Reihenfolge. Die Gruppen
 * stehen in der Reihenfolge ihres ersten Eintrags, Einträge ohne Gruppe zuletzt.
 */
export function gruppiereLinks(links: readonly Link[]): LinkGruppe[] {
  const rang = (link: Link) => link.reihenfolge ?? Number.MAX_SAFE_INTEGER;
  const gruppen = new Map<string, Link[]>();
  for (const link of [...links].sort((a, b) => rang(a) - rang(b) || a.bezeichnung.localeCompare(b.bezeichnung))) {
    const gruppe = link.gruppe?.trim() ?? '';
    gruppen.set(gruppe, [...(gruppen.get(gruppe) ?? []), link]);
  }
  return [...gruppen]
    .map(([gruppe, eintraege]) => ({ gruppe, links: eintraege }))
    .sort((a, b) => Number(a.gruppe === '') - Number(b.gruppe === ''));
}

/** SEC-N-030: Geöffnet wird ausschließlich https. */
export function istSicher(url: string): boolean {
  return /^https:\/\//i.test(url.trim());
}
