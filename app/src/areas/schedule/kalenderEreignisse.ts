// Requirement „Kalenderexport in Gerätekalender": die Termine eines Exports als
// Kalendereinträge. Reine Funktion, ohne Zugriff auf den Gerätekalender.

import { berlinZuUtc, ZONE, type Exporttermin, type Wanduhrzeit } from './ics';

export interface Kalenderereignis {
  titel: string;
  ort: string | undefined;
  notizen: string | undefined;
  beginn: Date;
  ende: Date;
  zeitzone: string;
  /** Zahl der wöchentlichen Vorkommen; 1 ist ein einmaliger Eintrag. */
  wochen: number;
}

/**
 * Zusammenhängende Wochen einer Serie. Ein ausgenommener Tag teilt sie in zwei
 * Serien: Ein einzelnes Vorkommen nachträglich zu löschen, unterstützt
 * `expo-calendar` 57 unter Android nicht zuverlässig (ein ISO-Datum scheitert
 * dort an `toLong()`).
 */
function abschnitte({ tage, ausgenommen }: Wanduhrzeit): string[][] {
  if (ausgenommen === null) return [tage];
  const i = tage.indexOf(ausgenommen);
  return [tage.slice(0, i), tage.slice(i + 1)].filter((teil) => teil.length > 0);
}

export function kalenderEreignisse(termine: readonly Exporttermin[]): Kalenderereignis[] {
  return termine.flatMap(({ titel, ort, beschreibung, zeit }) => {
    const angaben = { titel, ort, notizen: beschreibung, zeitzone: ZONE };
    if (zeit.art === 'zeitpunkt') {
      return [{ ...angaben, beginn: zeit.beginn, ende: zeit.ende, wochen: 1 }];
    }
    return abschnitte(zeit).map((tage) => ({
      ...angaben,
      beginn: berlinZuUtc(tage[0]!, zeit.beginnMin),
      ende: berlinZuUtc(tage[0]!, zeit.endeMin),
      wochen: tage.length,
    }));
  });
}
