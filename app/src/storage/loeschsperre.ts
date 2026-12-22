// Schreibsperre für „Alle lokalen Daten löschen": Ab Beginn des Löschens darf
// kein noch laufender Vorgang (Token-Erneuerung, gedrosselter Query-Persister,
// verzögertes Speichern eines Bereichs) etwas zurückschreiben. Sie bleibt bis
// zum Neustart der JavaScript-Laufzeit bestehen.

let gesperrt = false;

export function sperreSchreibvorgaenge(): void {
  gesperrt = true;
}

export function schreibenGesperrt(): boolean {
  return gesperrt;
}

export function __hebeSchreibsperreAufFuerTest(): void {
  gesperrt = false;
}
