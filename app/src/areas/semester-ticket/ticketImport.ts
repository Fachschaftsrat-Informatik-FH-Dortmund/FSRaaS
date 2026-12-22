import { Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';

import { AppError, logError } from '@/errors/AppError';
import { renderFirstPage } from '../../../modules/ticket-pdf';
import { MAX_TICKET_BYTES, TICKET_MIME_TYPES, bildmasse, erkenneFormat, mimeVon } from './format';
import { ticketSpeichern, type TicketMeta } from './ticketAblage';

// Requirement „Import eines Semesterticket-Bilds" (Capability `semester-ticket`):
// Systemdateiauswahl → Formatprüfung an den ersten Bytes → bei PDF die erste
// Seite rendern, bei PNG/JPEG das Bild unverändert übernehmen → verschlüsselt
// ablegen. Kein automatischer Bezug (SEC-F-040, INT-017).
//
// Klartext-Zwischendateien (PDF-Kopie, gerenderte Seite, unter iOS die Kopie der
// Dateiauswahl) liegen nur kurz im App-eigenen Cache und werden in jedem Fall
// gelöscht (design.md, Entscheidung 2).

/** Zielbreite der gerenderten PDF-Seite (design.md, Entscheidung 2). */
export const RENDER_BREITE_PX = 2000;

export type ImportFehlerGrund = 'format' | 'zuGross' | 'speichern';

export class TicketImportFehler extends AppError {
  readonly grund: ImportFehlerGrund;

  constructor(grund: ImportFehlerGrund, cause?: unknown) {
    super({
      kind: grund === 'speichern' ? 'unknown' : 'parse',
      code: `ticket_import_${grund}`,
      message: `ticket.importFehler.${grund}`,
      retryable: true,
      cause,
    });
    this.name = 'TicketImportFehler';
    this.grund = grund;
  }
}

export type ImportErgebnis = { status: 'importiert'; meta: TicketMeta } | { status: 'abgebrochen' };

/** Öffnet die Systemdateiauswahl und importiert die gewählte Datei. */
export async function ticketImportieren(jetzt: () => Date = () => new Date()): Promise<ImportErgebnis> {
  const auswahl = await File.pickFileAsync({ mimeTypes: [...TICKET_MIME_TYPES] });
  if (auswahl.canceled) return { status: 'abgebrochen' };

  const quelle = auswahl.result;
  try {
    const meta = await ticketAusDateiImportieren(quelle, jetzt());
    return { status: 'importiert', meta };
  } finally {
    // iOS übergibt eine Kopie im App-eigenen tmp-Verzeichnis (asCopy); die
    // ist nach dem Import überflüssiger Klartext. Unter Android ist die Quelle
    // die Originaldatei der Nutzerin (content://) und bleibt unangetastet.
    if (Platform.OS === 'ios' && quelle.uri.startsWith('file://')) loeschenOhneWurf(quelle, 'ticket.import.pickedCopy');
  }
}

/** Importiert eine bereits gewählte Datei. Wirft {@link TicketImportFehler}. */
export async function ticketAusDateiImportieren(quelle: File, zeitpunkt: Date): Promise<TicketMeta> {
  if (quelle.size > MAX_TICKET_BYTES) throw new TicketImportFehler('zuGross');

  let bytes: Uint8Array;
  try {
    bytes = await quelle.bytes();
  } catch (error) {
    logError('ticket.import.read', error);
    throw new TicketImportFehler('format', error);
  }
  if (bytes.length > MAX_TICKET_BYTES) throw new TicketImportFehler('zuGross');

  const format = erkenneFormat(bytes);
  if (format === null) throw new TicketImportFehler('format');

  let meta: TicketMeta;
  let bild: Uint8Array;
  if (format === 'pdf') {
    ({ meta, bild } = await pdfRendern(bytes, zeitpunkt));
  } else {
    const masse = bildmasse(bytes, format);
    if (!masse) throw new TicketImportFehler('format');
    bild = bytes;
    meta = {
      art: 'bild',
      mime: mimeVon(format),
      breitePx: masse.breite,
      hoehePx: masse.hoehe,
      importiertAm: zeitpunkt.toISOString(),
    };
  }

  try {
    await ticketSpeichern(meta, bild);
  } catch (error) {
    throw new TicketImportFehler('speichern', error);
  }
  return meta;
}

async function pdfRendern(pdf: Uint8Array, zeitpunkt: Date): Promise<{ meta: TicketMeta; bild: Uint8Array }> {
  const kopie = new File(Paths.cache, `ticket-import-${randomUUID()}.pdf`);
  let gerendert: File | null = null;
  try {
    try {
      kopie.create();
      kopie.write(pdf);
    } catch (error) {
      throw new TicketImportFehler('speichern', logError('ticket.import.copy', error));
    }

    let seite;
    try {
      seite = await renderFirstPage(kopie.uri, RENDER_BREITE_PX);
    } catch (error) {
      // Beschädigt, passwortgeschützt oder vom Renderer nicht lesbar.
      logError('ticket.import.render', error);
      throw new TicketImportFehler('format', error);
    }
    gerendert = new File(seite.uri);

    let bild: Uint8Array;
    try {
      bild = await gerendert.bytes();
    } catch (error) {
      logError('ticket.import.readRender', error);
      throw new TicketImportFehler('format', error);
    }

    return {
      bild,
      meta: {
        art: 'pdf',
        mime: 'image/png',
        breitePx: seite.widthPx,
        hoehePx: seite.heightPx,
        seiteBreitePt: seite.pageWidthPt,
        seiteHoehePt: seite.pageHeightPt,
        importiertAm: zeitpunkt.toISOString(),
      },
    };
  } finally {
    loeschenOhneWurf(kopie, 'ticket.import.cleanupCopy');
    if (gerendert) loeschenOhneWurf(gerendert, 'ticket.import.cleanupRender');
  }
}

/** Aufräumen darf den eigentlichen Fehler nicht überdecken, wird aber protokolliert (SEC-F-060). */
function loeschenOhneWurf(datei: File, kontext: string): void {
  try {
    if (datei.exists) datei.delete();
  } catch (error) {
    logError(kontext, error);
  }
}
