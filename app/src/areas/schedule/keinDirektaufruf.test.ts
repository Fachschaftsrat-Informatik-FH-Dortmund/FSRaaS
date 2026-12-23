import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { quelldateienUnter } from '@/testing/quelldateien';

// Capability `architecture`, Requirement „Direkter Zugriff bei reinen
// Lesepfaden": Stundenplandaten bezieht die App ausschließlich über das eigene
// Backend (ADR 0022). Geprüft wird der Quelltext, weil sich ein unterbliebener
// Netzaufruf nicht beobachten lässt.

const APP = join(__dirname, '..', '..', '..');

describe('Direkter Zugriff bei reinen Lesepfaden', () => {
  const dateien = ['src', 'app']
    .flatMap((ordner) => quelldateienUnter(join(APP, ordner), /\.(tsx?|json)$/))
    .filter((pfad) => !/\.test\.tsx?$/.test(pfad));

  it('Stundenplan ohne Aggregation: nennt den Dienst der Hochschule an keiner Stelle des App-Quelltexts', () => {
    expect(dateien.length).toBeGreaterThan(0);
    const treffer = dateien.filter((pfad) => readFileSync(pfad, 'utf8').includes('ws.inf.fh-dortmund.de'));
    expect(treffer).toEqual([]);
  });
});
