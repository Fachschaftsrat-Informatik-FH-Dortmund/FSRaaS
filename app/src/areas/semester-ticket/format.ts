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
