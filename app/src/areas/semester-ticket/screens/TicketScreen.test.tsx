/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock-Fabriken laden die Testersatzmodule */
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import i18n from '@/i18n';
import { useConsent } from '@/consent/ConsentProvider';
import { useTicketAusschnitt } from '../api';
import { __dateien } from '../testing/fakeFileSystem';
import { __eintraege } from '../testing/fakeSecureStore';
import { ticketSpeichern, type TicketMeta } from '../ticketAblage';
import { TicketImportFehler, ticketImportieren } from '../ticketImport';
import { TicketScreen } from './TicketScreen';

jest.mock('expo-file-system', () => require('../testing/fakeFileSystem'));
jest.mock('expo-crypto', () => require('../testing/fakeCrypto'));
jest.mock('expo-secure-store', () => require('../testing/fakeSecureStore'));
jest.mock('../../../../modules/ticket-pdf', () => ({ renderFirstPage: jest.fn() }));
jest.mock('../ticketImport', () => ({
  ...jest.requireActual('../ticketImport'),
  ticketImportieren: jest.fn(),
}));
jest.mock('../api', () => ({ useTicketAusschnitt: jest.fn() }));
// Die Helligkeitssteuerung hat eigene Tests (helligkeit.test.ts).
jest.mock('../helligkeit', () => ({ useTicketHelligkeit: jest.fn() }));
jest.mock('@/consent/ConsentProvider', () => ({ useConsent: jest.fn() }));

const importieren = ticketImportieren as jest.MockedFunction<typeof ticketImportieren>;
const ausschnitt = useTicketAusschnitt as jest.Mock;
const consent = useConsent as jest.Mock;

const PDF_META: TicketMeta = {
  art: 'pdf',
  mime: 'image/png',
  breitePx: 2000,
  hoehePx: 2829,
  seiteBreitePt: 595,
  seiteHoehePt: 842,
  importiertAm: '2026-12-03T09:30:00.000Z',
};
const BILD = new Uint8Array(Buffer.from('GERENDERTE-SEITE'));
const BILD_URI = `data:image/png;base64,${Buffer.from(BILD).toString('base64')}`;

function stil(testID: string) {
  return StyleSheet.flatten(screen.getByTestId(testID).props.style);
}

async function anzeigeBereit() {
  await screen.findByTestId('ticket-bild');
  // Ohne Layout misst der Anzeigebereich 0 × 0; ein Hochformat-Bereich wie auf dem Telefon.
  await act(async () => {
    fireEvent(screen.getByTestId('ticket-bereich'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 600 } },
    });
  });
}

beforeEach(async () => {
  __dateien.clear();
  __eintraege.clear();
  importieren.mockReset();
  ausschnitt.mockReturnValue({ data: undefined });
  consent.mockReturnValue({ personalDataAllowed: true, status: 'accepted', accept: jest.fn() });
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await i18n.changeLanguage('de');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Import eines Semesterticket-Bilds', () => {
  it('weist im Leerzustand auf den Import als nächsten Schritt hin', async () => {
    render(<TicketScreen />);
    expect(await screen.findByText('Noch kein Ticket hinterlegt')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ticket importieren' })).toBeTruthy();
  });

  it('zeigt das Ticket direkt nach erfolgreichem Import an', async () => {
    importieren.mockImplementation(async () => {
      await ticketSpeichern(PDF_META, BILD);
      return { status: 'importiert', meta: PDF_META };
    });
    render(<TicketScreen />);

    fireEvent.press(await screen.findByRole('button', { name: 'Ticket importieren' }));

    expect((await screen.findByTestId('ticket-bild')).props.source).toEqual({ uri: BILD_URI });
    expect(screen.getByLabelText('Semesterticket, importiert am 03.12.2026')).toBeTruthy();
  });

  describe('Nicht unterstütztes Format', () => {
    it('meldet den Formatfehler mit Hinweis auf die unterstützten Formate', async () => {
      importieren.mockRejectedValue(new TicketImportFehler('format'));
      render(<TicketScreen />);

      fireEvent.press(await screen.findByRole('button', { name: 'Ticket importieren' }));

      expect(await screen.findByText(/Unterstützt werden PDF, PNG und JPEG/)).toBeTruthy();
      expect(screen.getByText('Noch kein Ticket hinterlegt')).toBeTruthy();
    });
  });

  describe('Fehlgeschlagener Import ersetzt kein vorhandenes Ticket', () => {
    it('zeigt nach einem gescheiterten Ersetzen weiter das bisherige Ticket', async () => {
      await ticketSpeichern(PDF_META, BILD);
      importieren.mockRejectedValue(new TicketImportFehler('speichern'));
      render(<TicketScreen />);

      fireEvent.press(await screen.findByRole('button', { name: 'Neues Ticket importieren' }));

      expect(await screen.findByText(/Ein bisher hinterlegtes Ticket bleibt erhalten/)).toBeTruthy();
      expect(screen.getByTestId('ticket-bild').props.source).toEqual({ uri: BILD_URI });
    });
  });
});

describe('Lokale Speicherung des importierten Tickets', () => {
  it('zeigt ein früher hinterlegtes Ticket beim Öffnen ohne erneuten Import', async () => {
    await ticketSpeichern(PDF_META, BILD);
    render(<TicketScreen />);
    expect((await screen.findByTestId('ticket-bild')).props.source).toEqual({ uri: BILD_URI });
    expect(importieren).not.toHaveBeenCalled();
  });

  it('meldet ein nicht mehr lesbares Ticket und bietet das Löschen an, statt es still zu verwerfen', async () => {
    await ticketSpeichern(PDF_META, BILD);
    __eintraege.clear(); // Schlüssel fehlt, etwa nach Wiederherstellung aus einem Backup
    render(<TicketScreen />);

    expect(await screen.findByText('Ticket konnte nicht gelesen werden')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ticket löschen' })).toBeTruthy();
  });
});

describe('Serverseitig gepflegter Bildausschnitt', () => {
  it('zeigt den gepflegten Ausschnitt: das Bild ist größer als der Rahmen und verschoben', async () => {
    ausschnitt.mockReturnValue({ data: { links: 71, oben: 65, rechts: 314, unten: 218 } });
    await ticketSpeichern(PDF_META, BILD);
    render(<TicketScreen />);
    await anzeigeBereit();

    const rahmen = stil('ticket-rahmen');
    const bild = stil('ticket-bild');
    expect(rahmen.width).toBe(360);
    expect(bild.width).toBeCloseTo(360 / ((314 - 71) / 595));
    expect(bild.left).toBeCloseTo(-(71 / 595) * (bild.width as number));
    expect(bild.top).toBeLessThan(0);
  });
});

describe('Vollständige Anzeige bei unerwartetem Fahrausweis-Aufbau', () => {
  it('zeigt die ganze Seite mit Hinweis, wenn der Ausschnitt nicht auf die Seite passt', async () => {
    ausschnitt.mockReturnValue({ data: { links: 71, oben: 65, rechts: 900, unten: 218 } });
    await ticketSpeichern(PDF_META, BILD);
    render(<TicketScreen />);
    await anzeigeBereit();

    expect(screen.getByText(/passt nicht zu diesem Ticket/)).toBeTruthy();
    expect(stil('ticket-bild')).toMatchObject({ left: -0, top: -0 });
    expect(stil('ticket-bild').width).toBe(stil('ticket-rahmen').width);
    expect(screen.queryByRole('radio', { name: 'Ausschnitt' })).toBeNull();
  });

  it('zeigt die ganze Seite ohne Hinweis, solange kein Ausschnitt vorliegt (offline)', async () => {
    await ticketSpeichern(PDF_META, BILD);
    render(<TicketScreen />);
    await anzeigeBereit();

    expect(screen.queryByText(/passt nicht/)).toBeNull();
    expect(stil('ticket-bild').width).toBe(stil('ticket-rahmen').width);
  });
});

describe('Umschalten zwischen Ausschnitt und Gesamtdokument', () => {
  it('wechselt auf das ganze Dokument und zurück', async () => {
    ausschnitt.mockReturnValue({ data: { links: 71, oben: 65, rechts: 314, unten: 218 } });
    await ticketSpeichern(PDF_META, BILD);
    render(<TicketScreen />);
    await anzeigeBereit();
    const ausschnittBreite = stil('ticket-bild').width;

    fireEvent.press(screen.getByRole('radio', { name: 'Ganzes Dokument' }));
    await anzeigeBereit();
    expect(stil('ticket-bild').width).toBe(stil('ticket-rahmen').width);
    expect(stil('ticket-bild').left).toBeCloseTo(0);

    fireEvent.press(screen.getByRole('radio', { name: 'Ausschnitt' }));
    await anzeigeBereit();
    expect(stil('ticket-bild').width).toBeCloseTo(ausschnittBreite as number);
  });
});

describe('Zoom- und verschiebbare Ticketanzeige', () => {
  describe('Vergrößern ohne Geste', () => {
    it('vergrößert und setzt über Schaltflächen zurück', async () => {
      await ticketSpeichern(PDF_META, BILD);
      render(<TicketScreen />);
      await anzeigeBereit();
      const skala = () =>
        (stil('ticket-rahmen').transform as { scale?: number }[]).find((t) => 'scale' in t)?.scale;
      expect(skala()).toBe(1);

      fireEvent.press(screen.getByRole('button', { name: 'Vergrößern' }));
      expect(skala()).toBe(1.5);
      fireEvent.press(screen.getByRole('button', { name: 'Zoom zurücksetzen' }));
      expect(skala()).toBe(1);
    });
  });
});

describe('Löschen des hinterlegten Tickets', () => {
  it('fragt vor dem Löschen nach und löscht erst nach Bestätigung', async () => {
    await ticketSpeichern(PDF_META, BILD);
    render(<TicketScreen />);
    await screen.findByTestId('ticket-bild');

    fireEvent.press(screen.getByRole('button', { name: 'Ticket löschen' }));
    expect(screen.getByText(/lässt sich nicht rückgängig machen/)).toBeTruthy();
    expect(__dateien.size).toBe(1);

    fireEvent.press(screen.getByRole('button', { name: 'Löschen' }));

    expect(await screen.findByText('Noch kein Ticket hinterlegt')).toBeTruthy();
    expect(__dateien.size).toBe(0);
  });

  it('behält das Ticket, wenn die Rückfrage abgebrochen wird', async () => {
    await ticketSpeichern(PDF_META, BILD);
    render(<TicketScreen />);
    await screen.findByTestId('ticket-bild');

    fireEvent.press(screen.getByRole('button', { name: 'Ticket löschen' }));
    fireEvent.press(screen.getByRole('button', { name: 'Abbrechen' }));

    await waitFor(() => expect(screen.queryByText(/lässt sich nicht rückgängig machen/) === null).toBe(true));
    expect(screen.getByTestId('ticket-bild')).toBeTruthy();
    expect(__dateien.size).toBe(1);
  });
});

describe('Wirksame, versionierte Einwilligung vor Nutzung', () => {
  it('zeigt ohne Zustimmung das Gate statt des Tickets', async () => {
    consent.mockReturnValue({ personalDataAllowed: false, status: 'deferred', accept: jest.fn() });
    await ticketSpeichern(PDF_META, BILD);
    render(<TicketScreen />);

    expect(screen.getByText('Zustimmung erforderlich')).toBeTruthy();
    expect(screen.queryByTestId('ticket-bild')).toBeNull();
  });
});
