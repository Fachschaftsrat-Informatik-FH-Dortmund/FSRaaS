import { AppError } from '@/errors/AppError';
import type { QueryLike } from '@/ui/state/AsyncStates';
import type { FbwsStudiengang } from './fbwsClient';
import type { OfficialTermin } from './typen';

// Reine Ableitung des Anzeigezustands für alles, was an der Primärquelle des
// Lehrangebots (INT-001, INT-002) hängt — Requirements „Rückfallliste bei
// Studiengangsabruf" und „Fehlerzustand bei nicht abrufbarem Bestand des
// Lehrangebots". Beide Funktionen liefern die Form, die `AsyncStates` erwartet.
//
// Der Grund für die eigene Datei: Ohne Endpunktliste ist die Menge der
// abzurufenden Endpunkte leer, und eine leere Abfragemenge gilt als
// „vollständig geladen". Wer nur die Terminabfragen betrachtet, zeigt dann
// einen Leerzustand, obwohl die Quelle ausgefallen ist.

interface ListenAbfrage {
  data: FbwsStudiengang[] | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  isStale: boolean;
  error: unknown;
  dataUpdatedAt: number;
  refetch: () => unknown;
}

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
 * Fehler der Primärquelle als „nicht erreichbar", immer wiederholbar: Der
 * Client stuft Antworten wie 401 oder 404 als nicht wiederholbar ein, damit
 * nicht selbsttätig nachgefasst wird — die Nutzerin braucht den Bedienweg
 * trotzdem. Offline und Zeitüberschreitung behalten ihre eigene Meldung.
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
 * Endpunktliste aus Primärquelle und Rückfallliste. Eine zuvor geladene Liste
 * der Primärquelle geht vor; eine leere Rückfallliste zählt wie keine — sie
 * sagt nichts über das Lehrangebot. Eine leere Antwort der Primärquelle selbst
 * bleibt dagegen eine gültige, leere Liste.
 */
export function studiengaengeZustand(primaer: ListenAbfrage, rueckfall: ListenAbfrage): QueryLike<FbwsStudiengang[]> {
  const ausRueckfall = primaer.data === undefined && primaer.isError && (rueckfall.data?.length ?? 0) > 0;
  const data = primaer.data ?? (ausRueckfall ? rueckfall.data : undefined);
  const rueckfallOffen = primaer.isError && rueckfall.isPending;
  return {
    data,
    isPending: data === undefined && (primaer.isPending || rueckfallOffen),
    isError: data === undefined && primaer.isError && !rueckfallOffen,
    isFetching: primaer.isFetching || rueckfall.isFetching,
    isStale: primaer.isStale,
    error: primaer.isError ? quelleNichtErreichbar(primaer.error) : undefined,
    dataUpdatedAt: ausRueckfall ? rueckfall.dataUpdatedAt : primaer.dataUpdatedAt,
    refetch: () => {
      void primaer.refetch();
      if (primaer.isError) void rueckfall.refetch();
    },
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
