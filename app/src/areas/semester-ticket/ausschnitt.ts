import type { components } from '@/api/generated/schema';

// Requirements „Serverseitig gepflegter Bildausschnitt" und „Vollständige
// Anzeige bei unerwartetem Fahrausweis-Aufbau" (Capability `semester-ticket`).
//
// Der gepflegte Ausschnitt nennt Kanten in PDF-Punkten auf der ersten Seite,
// Ursprung oben links (design.md, Entscheidung 4). Er wird bei jeder Anzeige
// angewendet; das gespeicherte Bild ist immer die ganze Seite. Diese Funktion
// rechnet ihn in Seitenanteile um oder entscheidet für die Gesamtansicht.

export type Bildausschnitt = components['schemas']['Bildausschnitt'];

/** Was die Anzeige über das hinterlegte Ticket wissen muss. */
export interface TicketGeometrie {
  art: 'pdf' | 'bild';
  /** Seitenmaß in PDF-Punkten; nur bei `art: 'pdf'`. */
  seiteBreitePt?: number;
  seiteHoehePt?: number;
}

export type GesamtGrund = 'bild' | 'nichtGepflegt' | 'keineFlaeche' | 'ausserhalb';

export type Darstellung =
  | { modus: 'ausschnitt'; x: number; y: number; breite: number; hoehe: number }
  | { modus: 'gesamt'; grund: GesamtGrund };

export function darstellungFuer(
  ticket: TicketGeometrie,
  ausschnitt: Bildausschnitt | null | undefined,
): Darstellung {
  if (ticket.art === 'bild') return { modus: 'gesamt', grund: 'bild' };

  const seiteB = ticket.seiteBreitePt;
  const seiteH = ticket.seiteHoehePt;
  if (!ausschnitt || !seiteB || !seiteH || seiteB <= 0 || seiteH <= 0) {
    return { modus: 'gesamt', grund: 'nichtGepflegt' };
  }

  const { links, oben, rechts, unten } = ausschnitt;
  if (links === 0 && oben === 0 && rechts === 0 && unten === 0) {
    return { modus: 'gesamt', grund: 'nichtGepflegt' };
  }
  if (rechts <= links || unten <= oben) return { modus: 'gesamt', grund: 'keineFlaeche' };
  if (links < 0 || oben < 0 || rechts > seiteB || unten > seiteH) {
    return { modus: 'gesamt', grund: 'ausserhalb' };
  }

  return {
    modus: 'ausschnitt',
    x: links / seiteB,
    y: oben / seiteH,
    breite: (rechts - links) / seiteB,
    hoehe: (unten - oben) / seiteH,
  };
}
