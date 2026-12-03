import { requireOptionalNativeModule } from 'expo-modules-core';

// Lokales Expo-Modul `ticket-pdf` (Change `semesterticket`, design.md
// Entscheidung 2): rendert die erste Seite eines PDFs über das Betriebssystem
// (Android PdfRenderer, iOS PDFKit) als PNG in das Cache-Verzeichnis der App.

export interface RenderedPage {
  /** `file://`-URI der erzeugten PNG-Datei im Cache-Verzeichnis. */
  uri: string;
  widthPx: number;
  heightPx: number;
  /** Seitenmaß der ersten Seite in PDF-Punkten (1/72 Zoll). */
  pageWidthPt: number;
  pageHeightPt: number;
}

interface TicketPdfNative {
  renderFirstPage(fileUri: string, targetWidthPx: number): Promise<RenderedPage>;
}

/** Fehlercode des Moduls bei beschädigter, geschützter oder unlesbarer PDF. */
export const PDF_UNREADABLE = 'ERR_TICKET_PDF_UNREADABLE';

// Optional, damit der Web-Export (ohne natives Modul) den Bereich laden kann;
// dort ruft die Ansicht den Import gar nicht erst auf.
const native = requireOptionalNativeModule<TicketPdfNative>('TicketPdf');

export function renderFirstPage(fileUri: string, targetWidthPx: number): Promise<RenderedPage> {
  if (!native) return Promise.reject(new Error('TicketPdf native module is not available'));
  return native.renderFirstPage(fileUri, targetWidthPx);
}
