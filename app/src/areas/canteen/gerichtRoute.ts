// Adresse der Gericht-Detailansicht. Gerichtsschlüssel enthalten „|", „/" und
// „%", und der Router dekodiert Parameter teils mehrfach. Deshalb reisen sie in
// einer Form ohne „%", die jedes weitere Dekodieren unverändert übersteht.

export function kodiere(wert: string): string {
  return encodeURIComponent(wert).replace(/~/g, '%7E').replace(/%/g, '~');
}

/** `null`, wenn die Angabe fehlt oder unlesbar ist. */
export function dekodiere(wert: unknown): string | null {
  if (typeof wert !== 'string' || !wert) return null;
  try {
    return decodeURIComponent(wert.replace(/~/g, '%'));
  } catch {
    // Von Hand verfälschte Adresse: die Ansicht zeigt ihren Leerzustand.
    return null;
  }
}

export function gerichtZiel(schluessel: string, mensaId: string, datum: string) {
  return {
    pathname: '/canteen/gericht' as const,
    params: { schluessel: kodiere(schluessel), mensa: kodiere(mensaId), datum },
  };
}
