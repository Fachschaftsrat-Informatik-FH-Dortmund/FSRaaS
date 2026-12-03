// Requirement „Zoom- und verschiebbare Ticketanzeige" (Capability
// `semester-ticket`): Grenzen für Zwei-Finger-Zoom, Verschieben, Doppeltipp und
// die gestenfreien Schaltflächen. Reine Funktionen, damit die Ansicht nur noch
// Gesten auf diese Werte abbildet (design.md, Entscheidung 6).

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 6;
/** Doppeltipp schaltet zwischen 1 und diesem Wert. */
export const ZOOM_DOPPELTIPP = 2.5;
/** Faktor je Tipp auf „Vergrößern" bzw. „Verkleinern". */
export const ZOOM_SCHRITT = 1.5;

export interface Ansicht {
  zoom: number;
  /** Verschiebung in Bildpunkten des Anzeigebereichs, Mittelpunkt = 0. */
  x: number;
  y: number;
}

export const AUSGANG: Ansicht = { zoom: 1, x: 0, y: 0 };

export function begrenzeZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return ZOOM_MIN;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
}

/**
 * Begrenzt die Verschiebung so, dass das vergrößerte Bild den Anzeigebereich
 * nie freigibt: Bei Zoom z darf der Inhalt höchstens um (z − 1) · Größe / 2 in
 * jede Richtung wandern. Bei Zoom 1 ist keine Verschiebung möglich.
 */
export function begrenzeVerschiebung(
  ansicht: Ansicht,
  bereich: { breite: number; hoehe: number },
): Ansicht {
  const zoom = begrenzeZoom(ansicht.zoom);
  const maxX = ((zoom - 1) * bereich.breite) / 2;
  const maxY = ((zoom - 1) * bereich.hoehe) / 2;
  // `+ 0` macht aus −0 eine 0, damit die Ausgangsansicht eindeutig bleibt.
  const klemme = (v: number, m: number) => Math.min(m, Math.max(-m, v)) + 0;
  return { zoom, x: klemme(ansicht.x, maxX), y: klemme(ansicht.y, maxY) };
}

/**
 * Doppeltipp: aus der Ausgangsgröße auf {@link ZOOM_DOPPELTIPP} an die
 * Tippstelle heran, aus jeder Vergrößerung zurück auf die Ausgangsgröße.
 * `tipp` ist relativ zum Mittelpunkt des Anzeigebereichs.
 */
export function doppeltipp(
  ansicht: Ansicht,
  tipp: { x: number; y: number },
  bereich: { breite: number; hoehe: number },
): Ansicht {
  if (ansicht.zoom > ZOOM_MIN) return AUSGANG;
  const z = ZOOM_DOPPELTIPP;
  return begrenzeVerschiebung({ zoom: z, x: -tipp.x * (z - 1), y: -tipp.y * (z - 1) }, bereich);
}

/** Schaltflächen „Vergrößern"/„Verkleinern": Schritt um den Mittelpunkt. */
export function zoomSchritt(
  ansicht: Ansicht,
  richtung: 'rein' | 'raus',
  bereich: { breite: number; hoehe: number },
): Ansicht {
  const faktor = richtung === 'rein' ? ZOOM_SCHRITT : 1 / ZOOM_SCHRITT;
  const zoom = begrenzeZoom(ansicht.zoom * faktor);
  const verhaeltnis = zoom / ansicht.zoom;
  return begrenzeVerschiebung({ zoom, x: ansicht.x * verhaeltnis, y: ansicht.y * verhaeltnis }, bereich);
}
