import { bildmasse, erkenneFormat } from './format';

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

describe('Import eines Semesterticket-Bilds — Bildmaße', () => {
  it('liest Breite und Höhe aus dem PNG-Kopf', () => {
    const png = bytes(
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
      0, 0, 0x04, 0xb0, // 1200
      0, 0, 0x03, 0x20, // 800
      8, 6, 0, 0, 0,
    );
    expect(bildmasse(png, 'png')).toEqual({ breite: 1200, hoehe: 800 });
  });

  it('liest Breite und Höhe aus dem ersten SOF-Segment eines JPEG, hinter APP0', () => {
    const jpeg = bytes(
      0xff, 0xd8,
      0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, // APP0, Länge 4
      0xff, 0xc0, 0x00, 0x11, 0x08,
      0x02, 0x58, // Höhe 600
      0x03, 0x20, // Breite 800
      0x03, 0, 0, 0,
    );
    expect(bildmasse(jpeg, 'jpeg')).toEqual({ breite: 800, hoehe: 600 });
  });

  it('liefert null für einen abgeschnittenen Kopf', () => {
    expect(bildmasse(bytes(0x89, 0x50, 0x4e, 0x47), 'png')).toBeNull();
    expect(bildmasse(bytes(0xff, 0xd8, 0xff, 0xe0), 'jpeg')).toBeNull();
  });
});
