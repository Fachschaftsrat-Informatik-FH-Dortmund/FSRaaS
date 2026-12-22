// Zwischengespeicherte Raum- und Prüfungsplandaten gehören zur Sitzung
// (ADR 0022) und werden beim Abmelden verworfen. Der persönliche Stundenplan
// (planStore) und die Stundenplan-Termine bleiben. Wer eine neue geschützte
// Abfrage anlegt, ergänzt ihren Schlüssel hier.

import type { QueryClient } from '@tanstack/react-query';

const SCHLUESSEL: readonly unknown[] = [
  'raumuebersicht',
  'raeume',
  'raumbelegung',
  'laufwege',
  'pruefungsbestand',
  'pruefungsplanStand',
  'eigeneBewertungen',
];

/**
 * Entfernt die Abfragen aus dem Client und über dessen Persister auch vom Gerät.
 * Laufende Abrufe werden dabei abgebrochen; ihre Antwort kommt nicht mehr an.
 */
export function verwerfeGeschuetzteAbfragen(client: QueryClient): void {
  client.removeQueries({ predicate: (query) => SCHLUESSEL.includes(query.queryKey[0]) });
}
