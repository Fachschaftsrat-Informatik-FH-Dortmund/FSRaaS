// Alle Namen im gesicherten Systemspeicher an einer Stelle. Ein neuer Eintrag
// muss von „Alle lokalen Daten löschen" erfasst werden — ein Test legt jeden an
// und verlangt danach eine leere Ablage.

export const SECURE_SCHLUESSEL = {
  sitzung: 'fb4.session',
  ticket: 'fb4.ticket.key',
} as const;
