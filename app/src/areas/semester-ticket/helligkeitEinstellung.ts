import { useCallback, useSyncExternalStore } from 'react';

import { logError } from '@/errors/AppError';
import { readJson, writeJson } from '@/storage/kv';

// Requirement „Erhöhte Bildschirmhelligkeit in der Ticketansicht" (Capability
// `settings`, vormals SET-F-050): Schalter, ob die Ticketansicht die
// Bildschirmhelligkeit erhöht. Voreinstellung an, wie in der Alt-App
// (`increaseDisplayBrightnessInTicketView`). Reaktiver Modul-Speicher wie
// `canteen/priceGroup.ts`, damit Einstellungen und Ticketansicht denselben
// Stand teilen (ARCH-N-030).

const KEY = 'ticketBrightness';
const VORGABE = true;

let snapshot = VORGABE;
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
    readJson<boolean>(KEY, VORGABE)
      .then((v) => {
        snapshot = typeof v === 'boolean' ? v : VORGABE;
      })
      .catch((error) => logError('ticketBrightness.load', error))
      .finally(() => {
        geladen = true;
        melden();
      });
  }
  return () => {
    hoerer.delete(cb);
  };
}

function schreiben(next: boolean) {
  snapshot = next;
  geladen = true;
  melden();
  writeJson(KEY, next).catch((error) => logError('ticketBrightness.save', error));
}

/** Nur für Tests: Modulzustand zurücksetzen. */
export function __resetTicketHelligkeitForTest(): void {
  snapshot = VORGABE;
  geladen = false;
  ladeGestartet = false;
  hoerer.clear();
}

export function useHelligkeitEinstellung() {
  const erhoehen = useSyncExternalStore(subscribe, () => snapshot);
  const loaded = useSyncExternalStore(subscribe, () => geladen);
  const setErhoehen = useCallback((next: boolean) => schreiben(next), []);
  return { erhoehen, loaded, setErhoehen };
}
