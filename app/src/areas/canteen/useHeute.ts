import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { isoHeute } from './tageswahl';

/**
 * Der aktuelle Kalendertag, auch wenn die App über Nacht offen bleibt: neu
 * bestimmt beim Zurückkehren in den Vordergrund und im Minutentakt.
 */
export function useHeute(): string {
  const [heute, setHeute] = useState(() => isoHeute());
  useEffect(() => {
    const pruefen = () => setHeute(isoHeute());
    const abo = AppState.addEventListener('change', (zustand) => {
      if (zustand === 'active') pruefen();
    });
    const takt = setInterval(pruefen, 60_000);
    return () => {
      abo.remove();
      clearInterval(takt);
    };
  }, []);
  return heute;
}
