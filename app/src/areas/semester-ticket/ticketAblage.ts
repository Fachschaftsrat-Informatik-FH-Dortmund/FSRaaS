import {
  AESEncryptionKey, AESKeySize, AESSealedData, aesDecryptAsync, aesEncryptAsync,
} from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import { AppError, logError } from '@/errors/AppError';
import { schreibenGesperrt } from '@/storage/loeschsperre';
import { SECURE_SCHLUESSEL } from '@/storage/secureSchluessel';

// Requirements „Lokale Speicherung des importierten Tickets" und „Verschlüsselte
// Ablage des Tickets" (Capability `semester-ticket`, DATA-F-030/040).
//
// Ablage nach design.md, Entscheidung 3: ein AES-256-Schlüssel im gesicherten
// Systemspeicher, eine Datei `ticket.bin` im Dokumentenverzeichnis der App
// (DATA-F-170) mit zwei AES-GCM-versiegelten Teilen — Metadaten und Bild.
// Entschlüsselt wird nur in den Arbeitsspeicher; das Bild geht als `data:`-URI
// an die Anzeige, eine Klartextdatei entsteht nicht.
//
// Ersetzen ohne Verlust: neuer Inhalt nach `ticket.bin.neu`, dann Umbenennen
// über die alte Datei. Scheitert das Schreiben (etwa bei vollem Speicher),
// bleibt das bisherige Ticket unberührt.

const SCHLUESSEL_ID = SECURE_SCHLUESSEL.ticket;
const DATEINAME = 'ticket.bin';
const DATEINAME_NEU = 'ticket.bin.neu';
const FASSUNG = 1;

export interface TicketMeta {
  art: 'pdf' | 'bild';
  mime: 'image/png' | 'image/jpeg';
  breitePx: number;
  hoehePx: number;
  /** Seitenmaß der ersten PDF-Seite in PDF-Punkten; nur bei `art: 'pdf'`. */
  seiteBreitePt?: number;
  seiteHoehePt?: number;
  /** ISO-8601-Zeitpunkt des Imports. */
  importiertAm: string;
}

export interface GeladenesTicket {
  meta: TicketMeta;
  /** `data:`-URI des entschlüsselten Bilds. */
  bildUri: string;
}

/** Datei liegt vor, lässt sich aber nicht entschlüsseln (Schlüssel fehlt, Datei beschädigt). */
export class TicketLesefehler extends AppError {
  constructor(cause?: unknown) {
    super({ kind: 'parse', code: 'ticket_unreadable', message: 'ticket.lesefehlerTitel', retryable: false, cause });
    this.name = 'TicketLesefehler';
  }
}

interface Behaelter {
  fassung: number;
  /** Base64 des versiegelten Metadaten-JSON (IV + Chiffrat + Tag). */
  meta: string;
  /** Base64 des versiegelten Bilds. */
  bild: string;
}

const ablageDatei = () => new File(Paths.document, DATEINAME);
const neueDatei = () => new File(Paths.document, DATEINAME_NEU);

const SECURE_OPTIONEN: SecureStore.SecureStoreOptions = {
  // Kein Abgleich über den iCloud-Schlüsselbund, keine Übernahme in Backups:
  // Das Ticket gehört zu diesem Gerät (design.md, Entscheidung 3).
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

async function vorhandenerSchluessel(): Promise<AESEncryptionKey | null> {
  const kodiert = await SecureStore.getItemAsync(SCHLUESSEL_ID, SECURE_OPTIONEN);
  if (!kodiert) return null;
  return AESEncryptionKey.import(kodiert, 'base64');
}

async function schluesselFuerSchreiben(): Promise<AESEncryptionKey> {
  const vorhanden = await vorhandenerSchluessel();
  if (vorhanden) return vorhanden;
  const neu = await AESEncryptionKey.generate(AESKeySize.AES256);
  await SecureStore.setItemAsync(SECURE_SCHLUESSEL.ticket, await neu.encoded('base64'), SECURE_OPTIONEN);
  return neu;
}

/** Das Metadaten-JSON enthält nur ASCII (Zahlen, feste Kennungen, ISO-Datum). */
function jsonAlsBase64(wert: unknown): string {
  return btoa(JSON.stringify(wert));
}

export function ticketVorhanden(): boolean {
  return ablageDatei().exists;
}

/** Speichert ein Ticket verschlüsselt und ersetzt ein vorhandenes erst nach vollständigem Schreiben. */
export async function ticketSpeichern(meta: TicketMeta, bild: Uint8Array): Promise<void> {
  if (schreibenGesperrt()) throw logError('ticket.save', new Error('local data is being deleted'));
  const schluessel = await schluesselFuerSchreiben();
  const metaVersiegelt = await aesEncryptAsync(jsonAlsBase64(meta), schluessel);
  const bildVersiegelt = await aesEncryptAsync(bild, schluessel);
  const behaelter: Behaelter = {
    fassung: FASSUNG,
    meta: await metaVersiegelt.combined('base64'),
    bild: await bildVersiegelt.combined('base64'),
  };

  const neu = neueDatei();
  try {
    if (neu.exists) neu.delete();
    neu.create();
    neu.write(JSON.stringify(behaelter));
    await neu.move(ablageDatei(), { overwrite: true });
  } catch (error) {
    try {
      if (neueDatei().exists) neueDatei().delete();
    } catch (aufraeumFehler) {
      logError('ticket.save.cleanup', aufraeumFehler);
    }
    throw logError('ticket.save', error);
  }
}

/**
 * Lädt das hinterlegte Ticket. `null`, wenn keines hinterlegt ist; wirft
 * {@link TicketLesefehler}, wenn eine Datei vorliegt, die sich nicht lesen lässt
 * — nie still verworfen (SEC-F-060).
 */
export async function ticketLaden(): Promise<GeladenesTicket | null> {
  const datei = ablageDatei();
  if (!datei.exists) return null;

  try {
    const schluessel = await vorhandenerSchluessel();
    if (!schluessel) throw new Error('ticket key missing');
    const behaelter = JSON.parse(await datei.text()) as Behaelter;
    if (behaelter.fassung !== FASSUNG) throw new Error(`unknown ticket format ${behaelter.fassung}`);

    const metaB64 = await aesDecryptAsync(AESSealedData.fromCombined(behaelter.meta), schluessel, {
      output: 'base64',
    });
    const meta = JSON.parse(atob(metaB64)) as TicketMeta;
    const bildB64 = await aesDecryptAsync(AESSealedData.fromCombined(behaelter.bild), schluessel, {
      output: 'base64',
    });
    return { meta, bildUri: `data:${meta.mime};base64,${bildB64}` };
  } catch (error) {
    logError('ticket.load', error);
    throw new TicketLesefehler(error);
  }
}

/**
 * Requirement „Löschen des hinterlegten Tickets": entfernt Datei und Schlüssel.
 * Auch Teil von „Alle lokalen Daten löschen".
 */
export async function ticketLoeschen(): Promise<void> {
  try {
    for (const datei of [ablageDatei(), neueDatei()]) {
      if (datei.exists) datei.delete();
    }
    await SecureStore.deleteItemAsync(SCHLUESSEL_ID, SECURE_OPTIONEN);
  } catch (error) {
    throw logError('ticket.delete', error);
  }
}
