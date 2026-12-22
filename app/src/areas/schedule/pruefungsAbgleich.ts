import { useSyncExternalStore } from 'react';

import { logError } from '@/errors/AppError';
import { readJson, writeJson } from '@/storage/kv';

// Gerätelokaler Merkposten „zuletzt abgeglichen": der Änderungszeitpunkt des
// Prüfungsbestands, gegen den die Auswahl zuletzt ohne offenen Befund gehalten
// wurde. `null` heißt: beim nächsten Anzeigen abgleichen. Aufbau wie
// `semesterstand.ts`.

const KEY = 'schedulePruefungsAbgleich';

let stand: string | null = null;
let geladen = false;
let ladeGestartet = false;
const hoerer = new Set<() => void>();

function melden() {
  for (const h of hoerer) h();
}

function subscribe(cb: () => void): () => void {
  hoerer.add(cb);
  if (!ladeGestartet) {
    ladeGestartet = true;
    readJson<unknown>(KEY, null)
      .then((v) => {
        // Ein inzwischen geschriebener Stand hat Vorrang vor dem gelesenen.
        if (!geladen) stand = typeof v === 'string' ? v : null;
      })
      .catch((error) => logError('pruefungsAbgleich.load', error))
      .finally(() => {
        geladen = true;
        melden();
      });
  }
  return () => {
    hoerer.delete(cb);
  };
}

export function merkeAbgeglichen(next: string | null): void {
  stand = next;
  geladen = true;
  melden();
  writeJson(KEY, next).catch((error) => logError('pruefungsAbgleich.save', error));
}

/** Nur für Tests: Modulzustand zurücksetzen. */
export function __resetPruefungsAbgleichForTest(): void {
  stand = null;
  geladen = false;
  ladeGestartet = false;
  hoerer.clear();
}

export function useZuletztAbgeglichen() {
  const zuletzt = useSyncExternalStore(subscribe, () => stand);
  const loaded = useSyncExternalStore(subscribe, () => geladen);
  return { zuletzt, loaded, merke: merkeAbgeglichen };
}
