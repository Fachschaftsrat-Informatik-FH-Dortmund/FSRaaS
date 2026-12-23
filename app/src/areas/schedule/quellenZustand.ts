import { AppError } from '@/errors/AppError';
import type { QueryLike } from '@/ui/state/AsyncStates';
import type { FbwsStudiengang, OfficialTermin } from './typen';

// Reine Ableitung des Anzeigezustands für alles, was am Lehrangebot
// (Endpunkte und Termine) hängt — Requirements „Letzter Stand des Lehrangebots
// bei Ausfall" und „Fehlerzustand bei nicht abrufbarem Bestand des
// Lehrangebots". Beide Funktionen liefern die Form, die `AsyncStates` erwartet.
//
// Der Grund für die eigene Datei: Ohne Endpunktliste ist die Menge der
// abzurufenden Endpunkte leer, und eine leere Abfragemenge gilt als
// „vollständig geladen". Wer nur die Terminabfragen betrachtet, zeigt dann
// einen Leerzustand, obwohl die Quelle ausgefallen ist.

interface TerminBestand {
  termine: OfficialTermin[];
  alleGeladen: boolean;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  error?: unknown;
  refetch: () => void;
}

/**
 * Fehler beim Abruf als „nicht erreichbar", immer wiederholbar: Der Client
 * stuft Antworten wie 401 oder 404 als nicht wiederholbar ein, damit nicht
 * selbsttätig nachgefasst wird — die Nutzerin braucht den Bedienweg trotzdem.
 * Offline und Zeitüberschreitung behalten ihre eigene Meldung.
 */
export function quelleNichtErreichbar(ursache: unknown): AppError {
  const fehler = AppError.from(ursache);
  if (fehler.kind === 'offline' || fehler.kind === 'timeout') return fehler;
  return new AppError({
    kind: 'server',
    message: 'error.fbws',
    status: fehler.status,
    retryable: true,
    cause: ursache,
  });
}

/**
 * Endpunktliste: Ein vorliegender Stand geht jedem Fehler und jedem laufenden
 * Abruf vor; eine leere Antwort bleibt eine gültige, leere Liste.
 */
export function studiengaengeZustand(abfrage: QueryLike<FbwsStudiengang[]>): QueryLike<FbwsStudiengang[]> {
  const ohneStand = abfrage.data === undefined;
  return {
    ...abfrage,
    isPending: ohneStand && abfrage.isPending,
    isError: ohneStand && abfrage.isError,
    error: abfrage.isError ? quelleNichtErreichbar(abfrage.error) : undefined,
  };
}

/**
 * Auswahlbestand: Endpunktliste und Termine der gewählten Endpunkte zusammen.
 * Ohne gewählte Endpunkte gibt es nichts abzurufen — dann ist der leere Bestand
 * fachlich richtig, unabhängig vom Zustand der Quelle.
 */
export function auswahlbestandZustand(
  studiengaenge: QueryLike<FbwsStudiengang[]>,
  termine: TerminBestand,
  gewaehlteEndpunktAnzahl: number,
): QueryLike<OfficialTermin[]> {
  if (gewaehlteEndpunktAnzahl > 0 && studiengaenge.data === undefined) {
    return { ...studiengaenge, data: undefined };
  }
  return {
    data: termine.alleGeladen ? termine.termine : undefined,
    isPending: termine.isPending,
    isError: termine.isError,
    isFetching: termine.isFetching,
    isStale: false,
    error: termine.isError ? quelleNichtErreichbar(termine.error) : undefined,
    dataUpdatedAt: Date.now(),
    refetch: () => {
      studiengaenge.refetch();
      termine.refetch();
    },
  };
}
