import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { logError } from '@/errors/AppError';

// Requirement „iCal-Export": die Datei im Cache der App ablegen und über das
// Teilen-Blatt des Systems weitergeben. Dafür braucht es keine
// Geräteberechtigung. Die Datei bleibt liegen, weil die empfangende App sie
// verzögert lesen kann; der nächste Export ersetzt sie.

/** Fester Name ohne Personenbezug — zugleich die einzige Datei dieses Exports. */
export const EXPORT_DATEINAME = 'stundenplan.ics';

/** Wirft, wenn Schreiben oder Teilen scheitert. Ein Abbrechen im Teilen-Blatt ist kein Fehler. */
export async function teileStundenplan(inhalt: string, dialogTitle: string): Promise<void> {
  try {
    const datei = new File(Paths.cache, EXPORT_DATEINAME);
    if (datei.exists) datei.delete();
    datei.create();
    datei.write(inhalt);
    if (!(await Sharing.isAvailableAsync())) throw new Error('sharing unavailable');
    await Sharing.shareAsync(datei.uri, { mimeType: 'text/calendar', UTI: 'com.apple.ical.ics', dialogTitle });
  } catch (error) {
    throw logError('schedule.export', error);
  }
}
