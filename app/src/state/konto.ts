// Kennung (`sub`) des angemeldeten Kontos, auch außerhalb von React nutzbar
// (Offline-Schreib-Warteschlange). Der AuthProvider meldet die Quelle an.

export type Kontogeber = () => Promise<string | null>;

let kontogeber: Kontogeber | null = null;

/** Meldet die Quelle an; die Rückgabe meldet sie wieder ab. */
export function meldeKontogeberAn(geber: Kontogeber): () => void {
  kontogeber = geber;
  return () => {
    if (kontogeber === geber) kontogeber = null;
  };
}

/** `null`, wenn niemand angemeldet ist. */
export async function aktuellesKonto(): Promise<string | null> {
  return (await kontogeber?.()) ?? null;
}
