import { erkenneFormat } from './format';

const bytes = (...b: number[]) => new Uint8Array(b);

describe('Import eines Semesterticket-Bilds', () => {
  describe('Formaterkennung an den ersten Bytes', () => {
    it('erkennt eine PDF-Datei an „%PDF-"', () => {
      expect(erkenneFormat(bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37))).toBe('pdf');
    });

    it('erkennt eine PNG-Datei an ihrer Signatur', () => {
      expect(erkenneFormat(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('png');
    });

    it('erkennt eine JPEG-Datei an FF D8 FF', () => {
      expect(erkenneFormat(bytes(0xff, 0xd8, 0xff, 0xe0, 0x00))).toBe('jpeg');
    });

    it('lehnt eine umbenannte Textdatei ab, auch wenn sie „.pdf" heißt', () => {
      const text = new TextEncoder().encode('Hallo, ich bin kein Ticket');
      expect(erkenneFormat(text)).toBeNull();
    });

    it('lehnt eine leere oder zu kurze Datei ab', () => {
      expect(erkenneFormat(bytes())).toBeNull();
      expect(erkenneFormat(bytes(0x25, 0x50))).toBeNull();
    });

    it('lehnt ein GIF ab — nur PDF, PNG und JPEG werden angenommen', () => {
      expect(erkenneFormat(new TextEncoder().encode('GIF89a...'))).toBeNull();
    });
  });
});
