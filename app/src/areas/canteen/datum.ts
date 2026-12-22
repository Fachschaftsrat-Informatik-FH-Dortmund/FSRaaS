import type { TFunction } from 'i18next';

/** `YYYY-MM-DD` als „Freitag, 04.09.2026" in der Oberflächensprache. */
export function formatDatum(datum: string, t: TFunction): string {
  const [y, m, d] = datum.split('-').map(Number);
  const wd = new Date(y!, m! - 1, d!).getDay();
  return `${t(`mensa.weekday.${wd}`)}, ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}`;
}
