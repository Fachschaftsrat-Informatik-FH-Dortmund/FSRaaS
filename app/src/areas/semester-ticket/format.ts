// Requirement „Import eines Semesterticket-Bilds" (Capability `semester-ticket`):
// Das Format wird an den ersten Bytes erkannt, nicht am gemeldeten MIME-Typ
// oder an der Dateiendung (design.md, Entscheidung 1). Eine umbenannte Datei
// führt so zur Formatfehlermeldung statt in einen Renderfehler.

export type TicketFormat = 'pdf' | 'png' | 'jpeg';

/** Größte angenommene Datei. Tickets haben wenige hundert kB (design.md, Entscheidung 1). */
export const MAX_TICKET_BYTES = 20 * 1024 * 1024;

/** In der Systemdateiauswahl angebotene Typen. */
export const TICKET_MIME_TYPES = ['application/pdf', 'image/png', 'image/jpeg'] as const;

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];

function beginntMit(bytes: Uint8Array, signatur: number[]): boolean {
  if (bytes.length < signatur.length) return false;
  return signatur.every((b, i) => bytes[i] === b);
}

/** Erkennt das Dateiformat an der Signatur; `null` bei allem anderen. */
export function erkenneFormat(bytes: Uint8Array): TicketFormat | null {
  if (beginntMit(bytes, PDF)) return 'pdf';
  if (beginntMit(bytes, PNG)) return 'png';
  if (beginntMit(bytes, JPEG)) return 'jpeg';
  return null;
}

export function mimeVon(format: 'png' | 'jpeg'): 'image/png' | 'image/jpeg' {
  return format === 'png' ? 'image/png' : 'image/jpeg';
}

/**
 * Bildmaße aus dem Dateikopf (PNG: IHDR, JPEG: erstes SOF-Segment), ohne das
 * Bild zu dekodieren. `null`, wenn der Kopf keine Maße hergibt — dann gilt die
 * Datei als nicht lesbar.
 */
export function bildmasse(bytes: Uint8Array, format: 'png' | 'jpeg'): { breite: number; hoehe: number } | null {
  const u32 = (o: number) => ((bytes[o]! << 24) | (bytes[o + 1]! << 16) | (bytes[o + 2]! << 8) | bytes[o + 3]!) >>> 0;
  const u16 = (o: number) => (bytes[o]! << 8) | bytes[o + 1]!;

  if (format === 'png') {
    // Signatur (8) · Länge (4) · „IHDR" (4) · Breite (4) · Höhe (4)
    if (bytes.length < 24 || String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') return null;
    const breite = u32(16);
    const hoehe = u32(20);
    return breite > 0 && hoehe > 0 ? { breite, hoehe } : null;
  }

  let o = 2;
  while (o + 9 < bytes.length) {
    if (bytes[o] !== 0xff) return null;
    const marker = bytes[o + 1]!;
    if (marker === 0xff) {
      o += 1; // Füllbyte
      continue;
    }
    const laenge = u16(o + 2);
    // SOF0…SOF15 außer DHT (C4), JPG (C8) und DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const hoehe = u16(o + 5);
      const breite = u16(o + 7);
      return breite > 0 && hoehe > 0 ? { breite, hoehe } : null;
    }
    if (laenge < 2) return null;
    o += 2 + laenge;
  }
  return null;
}
