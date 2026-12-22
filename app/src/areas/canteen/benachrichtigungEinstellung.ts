import { useCallback, useSyncExternalStore } from 'react';

import { logError } from '@/errors/AppError';
import { readJson, writeJson } from '@/storage/kv';

// Requirement „Benachrichtigung über verfügbare Lieblingsgerichte
// ein-/ausschalten" (Capability `settings`). Voreinstellung an.

const KEY = 'favoriteDishNotification';

let snapshot = true;
let ladeGestartet = false;
const hoerer = new Set<() => void>();

const melden = () => hoerer.forEach((h) => h());

/** Ohne React, für den Hintergrundabgleich. */
export async function leseBenachrichtigungEin(): Promise<boolean> {
  return (await readJson<string>(KEY, 'an')) !== 'aus';
}

function subscribe(cb: () => void): () => void {
  hoerer.add(cb);
  if (!ladeGestartet) {
    ladeGestartet = true;
    leseBenachrichtigungEin()
      .then((ein) => {
        snapshot = ein;
        melden();
      })
      .catch((error: unknown) => logError('favoriteDishNotification.load', error));
  }
  return () => {
    hoerer.delete(cb);
  };
}

/** Nur für Tests: Modulzustand zurücksetzen. */
export function __resetBenachrichtigungEinstellungForTest(): void {
  snapshot = true;
  ladeGestartet = false;
  hoerer.clear();
}

export function useBenachrichtigungEinstellung() {
  const ein = useSyncExternalStore(subscribe, () => snapshot);
  const setEin = useCallback((next: boolean) => {
    snapshot = next;
    ladeGestartet = true;
    melden();
    return writeJson(KEY, next ? 'an' : 'aus').catch((error: unknown) =>
      void logError('favoriteDishNotification.save', error));
  }, []);
  return { ein, setEin };
}
