import lock from '../../../package-lock.json';
import daten from './assets/lizenzen.json';

type Eintrag = { name?: string; dev?: boolean; devOptional?: boolean; link?: boolean };

describe('Übersicht der verwendeten Open-Source-Bibliotheken', () => {
  // Nur Paketnamen: Fassungssprünge (Dependabot) brauchen keine neue Liste.
  it('führt genau die Laufzeitpakete aus package-lock.json', () => {
    const erwartet = new Set(
      Object.entries(lock.packages as Record<string, Eintrag>)
        .filter(([pfad, e]) => pfad && !e.dev && !e.devOptional && !e.link)
        .map(([pfad, e]) => e.name ?? pfad.split('node_modules/').pop()!),
    );
    const vorhanden = new Set(daten.pakete.map((p) => p.name));
    const befund = {
      fehlend: [...erwartet].filter((n) => !vorhanden.has(n)),
      ueberzaehlig: [...vorhanden].filter((n) => !erwartet.has(n)),
      erneuern: 'cd app && npm ci && npm run lizenzen',
    };
    expect(befund).toEqual({ fehlend: [], ueberzaehlig: [], erneuern: befund.erneuern });
  });

  it('verweist je Paket nur auf vorhandene Lizenztexte', () => {
    for (const paket of daten.pakete) {
      for (const i of paket.texte) expect(daten.texte[i]).toBeTruthy();
    }
  });
});
