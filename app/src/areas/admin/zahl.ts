// Zahlenfelder der Verwaltung: Der Bildschirm hält den eingegebenen Rohtext und
// parst erst beim Speichern. Ein Parsen je Tastendruck macht aus „1,5" eine 15
// und aus einem geleerten Feld eine 0.

/** Nicht-negative Dezimalzahl mit Komma oder Punkt; `null`, wenn ungültig oder leer. */
export function parseDezimal(text: string): number | null {
  const t = text.trim();
  if (!/^\d+([.,]\d+)?$/.test(t)) return null;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Ganze Zahl im Bereich `int32` des Backends; `null`, wenn ungültig oder leer. */
export function parseGanzzahl(text: string): number | null {
  const t = text.trim();
  if (!/^-?\d+$/.test(t)) return null;
  const n = Number(t);
  return Math.abs(n) <= 2_147_483_647 ? n : null;
}

/** Vorhandener Wert in der Schreibweise der Oberflächensprache. */
export function zahlText(n: number, sprache: string): string {
  return sprache.startsWith('de') ? String(n).replace('.', ',') : String(n);
}
