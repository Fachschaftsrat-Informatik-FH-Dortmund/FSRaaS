/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock-Fabriken laden die Testersatzmodule */
import { __dateien, __stoerung } from './testing/fakeFileSystem';
import { __eintraege } from './testing/fakeSecureStore';
import {
  TicketLesefehler, ticketLaden, ticketLoeschen, ticketSpeichern, ticketVorhanden, type TicketMeta,
} from './ticketAblage';

jest.mock('expo-file-system', () => require('./testing/fakeFileSystem'));
jest.mock('expo-crypto', () => require('./testing/fakeCrypto'));
jest.mock('expo-secure-store', () => require('./testing/fakeSecureStore'));

const meta: TicketMeta = {
  art: 'pdf',
  mime: 'image/png',
  breitePx: 2000,
  hoehePx: 2829,
  seiteBreitePt: 595,
  seiteHoehePt: 842,
  importiertAm: '2026-12-03T10:00:00.000Z',
};
// Wiedererkennbarer Bildinhalt, damit sich prüfen lässt, dass er nicht im Klartext abliegt.
const bild = new Uint8Array(Buffer.from('PNG-INHALT-MIT-NAME-ERIKA-MUSTERMANN'));
const bildBase64 = Buffer.from(bild).toString('base64');
const DATEI = 'file:///dokumente/ticket.bin';

beforeEach(() => {
  __dateien.clear();
  __eintraege.clear();
  __stoerung.schreiben = false;
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Lokale Speicherung des importierten Tickets', () => {
  it('liefert nach dem Speichern dasselbe Ticket wieder — auch bei einem späteren Start', async () => {
    expect(ticketVorhanden()).toBe(false);
    await expect(ticketLaden()).resolves.toBeNull();

    await ticketSpeichern(meta, bild);

    expect(ticketVorhanden()).toBe(true);
    const geladen = await ticketLaden();
    expect(geladen?.meta).toEqual(meta);
    expect(geladen?.bildUri).toBe(`data:image/png;base64,${bildBase64}`);
  });

  it('legt das Ticket im Dokumentenverzeichnis der App ab, nicht im Cache', async () => {
    await ticketSpeichern(meta, bild);
    expect([...__dateien.keys()]).toEqual([DATEI]);
  });
});

describe('Verschlüsselte Ablage des Tickets', () => {
  it('legt weder Bild noch Metadaten im Klartext ab', async () => {
    await ticketSpeichern(meta, bild);
    const inhalt = String(__dateien.get(DATEI));

    expect(inhalt).not.toContain(bildBase64);
    expect(inhalt).not.toContain('ERIKA');
    expect(inhalt).not.toContain('2026-12-03');
    expect(inhalt).not.toContain('image/png');
  });

  it('hält den Schlüssel im gesicherten Systemspeicher, nicht in der Ticketdatei', async () => {
    await ticketSpeichern(meta, bild);
    const schluessel = __eintraege.get('fb4.ticket.key');
    expect(schluessel).toBeDefined();
    expect(Buffer.from(schluessel!, 'base64')).toHaveLength(32); // AES-256
    expect(String(__dateien.get(DATEI))).not.toContain(schluessel!);
  });

  it('meldet eine veränderte Datei als Lesefehler, statt Unsinn anzuzeigen', async () => {
    await ticketSpeichern(meta, bild);
    const behaelter = JSON.parse(String(__dateien.get(DATEI)));
    const roh = Buffer.from(behaelter.bild, 'base64');
    roh[20] = roh[20]! ^ 0xff;
    behaelter.bild = roh.toString('base64');
    __dateien.set(DATEI, JSON.stringify(behaelter));

    await expect(ticketLaden()).rejects.toBeInstanceOf(TicketLesefehler);
  });

  it('meldet einen fehlenden Schlüssel als Lesefehler, statt das Ticket still zu verwerfen', async () => {
    await ticketSpeichern(meta, bild);
    __eintraege.clear();

    await expect(ticketLaden()).rejects.toBeInstanceOf(TicketLesefehler);
    expect(ticketVorhanden()).toBe(true);
  });
});

describe('Import eines Semesterticket-Bilds', () => {
  describe('Fehlgeschlagener Import ersetzt kein vorhandenes Ticket', () => {
    it('behält das bisherige Ticket, wenn das Schreiben des neuen scheitert (Speicher voll)', async () => {
      await ticketSpeichern(meta, bild);
      __stoerung.schreiben = true;

      const neu = new Uint8Array(Buffer.from('NEUES-TICKET'));
      await expect(ticketSpeichern({ ...meta, importiertAm: '2027-04-01T00:00:00.000Z' }, neu)).rejects.toThrow();

      __stoerung.schreiben = false;
      const geladen = await ticketLaden();
      expect(geladen?.meta.importiertAm).toBe(meta.importiertAm);
      expect(geladen?.bildUri).toContain(bildBase64);
      expect(__dateien.has('file:///dokumente/ticket.bin.neu')).toBe(false);
    });

    it('ersetzt das bisherige Ticket, sobald das neue vollständig gespeichert ist', async () => {
      await ticketSpeichern(meta, bild);
      const neu = new Uint8Array(Buffer.from('NEUES-TICKET'));
      await ticketSpeichern({ ...meta, art: 'bild', mime: 'image/jpeg' }, neu);

      const geladen = await ticketLaden();
      expect(geladen?.meta.art).toBe('bild');
      expect(geladen?.bildUri).toBe(`data:image/jpeg;base64,${Buffer.from(neu).toString('base64')}`);
    });
  });
});

describe('Löschen des hinterlegten Tickets', () => {
  it('entfernt Ticketdatei und Schlüssel', async () => {
    await ticketSpeichern(meta, bild);
    await ticketLoeschen();

    expect(ticketVorhanden()).toBe(false);
    expect(__dateien.size).toBe(0);
    expect(__eintraege.has('fb4.ticket.key')).toBe(false);
    await expect(ticketLaden()).resolves.toBeNull();
  });
});
