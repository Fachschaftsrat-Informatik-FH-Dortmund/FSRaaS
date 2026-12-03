/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock-Fabriken laden die Testersatzmodule */
import { Platform } from 'react-native';

import { renderFirstPage } from '../../../modules/ticket-pdf';
import { File, __dateien } from './testing/fakeFileSystem';
import { __eintraege } from './testing/fakeSecureStore';
import { ticketLaden, ticketVorhanden } from './ticketAblage';
import { RENDER_BREITE_PX, TicketImportFehler, ticketImportieren } from './ticketImport';

jest.mock('expo-file-system', () => require('./testing/fakeFileSystem'));
jest.mock('expo-crypto', () => require('./testing/fakeCrypto'));
jest.mock('expo-secure-store', () => require('./testing/fakeSecureStore'));
jest.mock('../../../modules/ticket-pdf', () => ({ renderFirstPage: jest.fn() }));

const render = renderFirstPage as jest.MockedFunction<typeof renderFirstPage>;
const pick = File.pickFileAsync as jest.Mock;

const PDF = new Uint8Array(Buffer.from('%PDF-1.7\n…Ticket…'));
const PNG_BILD = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
  0, 0, 0x02, 0x58, 0, 0, 0x01, 0x90, 8, 6, 0, 0, 0,
]); // 600 × 400
const GERENDERT = new Uint8Array([...PNG_BILD.subarray(0, 16), 0, 0, 0x07, 0xd0, 0, 0, 0x0b, 0x0d, 8, 6, 0, 0, 0]);
const jetzt = () => new Date('2026-12-03T09:30:00.000Z');

function waehle(uri: string, inhalt: Uint8Array) {
  __dateien.set(uri, inhalt);
  pick.mockResolvedValueOnce({ canceled: false, result: new File(uri) });
}

const cacheDateien = () => [...__dateien.keys()].filter((k) => k.startsWith('file:///cache'));

beforeEach(() => {
  __dateien.clear();
  __eintraege.clear();
  pick.mockReset();
  render.mockReset();
  render.mockImplementation(async (uri: string, breite: number) => {
    expect(__dateien.has(uri)).toBe(true); // die PDF-Kopie liegt zum Rendern vor
    __dateien.set('file:///cache/ticket-render-1.png', GERENDERT);
    return { uri: 'file:///cache/ticket-render-1.png', widthPx: breite, heightPx: 2829, pageWidthPt: 595, pageHeightPt: 842 };
  });
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Import eines Semesterticket-Bilds', () => {
  it('bietet in der Systemdateiauswahl PDF, PNG und JPEG an', async () => {
    pick.mockResolvedValueOnce({ canceled: true, result: null });
    await ticketImportieren(jetzt);
    expect(pick).toHaveBeenCalledWith({ mimeTypes: ['application/pdf', 'image/png', 'image/jpeg'] });
  });

  describe('Import aus PDF', () => {
    it('übernimmt das Bild der ersten Seite samt Seitenmaß in PDF-Punkten', async () => {
      waehle('content://downloads/ticket.pdf', PDF);

      const ergebnis = await ticketImportieren(jetzt);

      expect(render).toHaveBeenCalledWith(expect.stringMatching(/^file:\/\/\/cache\/ticket-import-.*\.pdf$/), RENDER_BREITE_PX);
      expect(ergebnis).toEqual({
        status: 'importiert',
        meta: {
          art: 'pdf', mime: 'image/png', breitePx: 2000, hoehePx: 2829,
          seiteBreitePt: 595, seiteHoehePt: 842, importiertAm: '2026-12-03T09:30:00.000Z',
        },
      });
      const geladen = await ticketLaden();
      expect(geladen?.bildUri).toBe(`data:image/png;base64,${Buffer.from(GERENDERT).toString('base64')}`);
    });

    it('löscht PDF-Kopie und gerenderte Seite aus dem Cache, die Originaldatei bleibt', async () => {
      waehle('content://downloads/ticket.pdf', PDF);
      await ticketImportieren(jetzt);

      expect(cacheDateien()).toEqual([]);
      expect(__dateien.has('content://downloads/ticket.pdf')).toBe(true);
    });

    it('löscht unter iOS die Kopie, die die Dateiauswahl im App-Verzeichnis anlegt', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios');
      waehle('file:///tmp/de.fsrfb4.app-Inbox/ticket.pdf', PDF);
      await ticketImportieren(jetzt);

      expect(__dateien.has('file:///tmp/de.fsrfb4.app-Inbox/ticket.pdf')).toBe(false);
    });
  });

  describe('Import aus Bilddatei', () => {
    it('übernimmt ein PNG unverändert, ohne zu rendern', async () => {
      waehle('content://media/ticket.png', PNG_BILD);

      const ergebnis = await ticketImportieren(jetzt);

      expect(render).not.toHaveBeenCalled();
      expect(ergebnis).toMatchObject({
        status: 'importiert',
        meta: { art: 'bild', mime: 'image/png', breitePx: 600, hoehePx: 400 },
      });
      expect((await ticketLaden())?.bildUri).toBe(`data:image/png;base64,${Buffer.from(PNG_BILD).toString('base64')}`);
    });
  });

  describe('Nicht unterstütztes Format', () => {
    it('meldet eine Datei, die weder PDF noch PNG noch JPEG ist, und speichert nichts', async () => {
      waehle('content://downloads/ticket.pdf', new TextEncoder().encode('kein Ticket'));

      await expect(ticketImportieren(jetzt)).rejects.toMatchObject({ grund: 'format' });
      expect(ticketVorhanden()).toBe(false);
    });

    it('meldet eine PDF, die der Renderer nicht lesen kann, und räumt den Cache auf', async () => {
      render.mockRejectedValueOnce(Object.assign(new Error('broken'), { code: 'ERR_TICKET_PDF_UNREADABLE' }));
      waehle('content://downloads/ticket.pdf', PDF);

      const fehler = await ticketImportieren(jetzt).catch((e: unknown) => e);
      expect(fehler).toBeInstanceOf(TicketImportFehler);
      expect((fehler as TicketImportFehler).grund).toBe('format');
      expect(ticketVorhanden()).toBe(false);
      expect(cacheDateien()).toEqual([]);
    });

    it('lehnt eine übergroße Datei ab', async () => {
      waehle('content://downloads/riesig.pdf', new Uint8Array(20 * 1024 * 1024 + 1));
      await expect(ticketImportieren(jetzt)).rejects.toMatchObject({ grund: 'zuGross' });
    });
  });

  it('speichert nichts, wenn die Nutzerin die Auswahl abbricht', async () => {
    pick.mockResolvedValueOnce({ canceled: true, result: null });
    await expect(ticketImportieren(jetzt)).resolves.toEqual({ status: 'abgebrochen' });
    expect(ticketVorhanden()).toBe(false);
  });

  describe('Fehlgeschlagener Import ersetzt kein vorhandenes Ticket', () => {
    it('behält das bisherige Ticket, wenn die neue Datei kein Ticketformat hat', async () => {
      waehle('content://media/alt.png', PNG_BILD);
      await ticketImportieren(jetzt);

      waehle('content://downloads/falsch.txt', new TextEncoder().encode('Hallo'));
      await expect(ticketImportieren(jetzt)).rejects.toBeInstanceOf(TicketImportFehler);

      expect((await ticketLaden())?.meta.art).toBe('bild');
    });
  });
});
