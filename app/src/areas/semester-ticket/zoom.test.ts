import {
  AUSGANG, ZOOM_DOPPELTIPP, ZOOM_MAX, ZOOM_MIN,
  begrenzeVerschiebung, begrenzeZoom, doppeltipp, zoomSchritt,
} from './zoom';

const bereich = { breite: 300, hoehe: 200 };

describe('Zoom- und verschiebbare Ticketanzeige', () => {
  it('begrenzt den Zoom auf den erlaubten Bereich', () => {
    expect(begrenzeZoom(0.2)).toBe(ZOOM_MIN);
    expect(begrenzeZoom(50)).toBe(ZOOM_MAX);
    expect(begrenzeZoom(2)).toBe(2);
    expect(begrenzeZoom(Number.NaN)).toBe(ZOOM_MIN);
  });

  it('lässt in Ausgangsgröße keine Verschiebung zu', () => {
    expect(begrenzeVerschiebung({ zoom: 1, x: 50, y: -40 }, bereich)).toEqual(AUSGANG);
  });

  it('lässt vergrößert Verschieben bis zum Bildrand zu, nicht darüber hinaus', () => {
    // Zoom 2: höchstens (2 − 1) · 300 / 2 = 150 waagerecht, 100 senkrecht.
    expect(begrenzeVerschiebung({ zoom: 2, x: 120, y: -80 }, bereich)).toEqual({ zoom: 2, x: 120, y: -80 });
    expect(begrenzeVerschiebung({ zoom: 2, x: 500, y: -500 }, bereich)).toEqual({ zoom: 2, x: 150, y: -100 });
  });

  it('vergrößert per Doppeltipp an die Tippstelle und verkleinert beim zweiten zurück', () => {
    const rein = doppeltipp(AUSGANG, { x: 40, y: -20 }, bereich);
    expect(rein.zoom).toBe(ZOOM_DOPPELTIPP);
    // Die Tippstelle rückt zur Mitte: Verschiebung entgegen der Tippstelle.
    expect(rein.x).toBeLessThan(0);
    expect(rein.y).toBeGreaterThan(0);
    expect(doppeltipp(rein, { x: 0, y: 0 }, bereich)).toEqual(AUSGANG);
  });

  describe('Vergrößern ohne Geste', () => {
    it('vergrößert schrittweise über die Schaltfläche bis zur Obergrenze', () => {
      let a = AUSGANG;
      for (let i = 0; i < 10; i += 1) a = zoomSchritt(a, 'rein', bereich);
      expect(a.zoom).toBe(ZOOM_MAX);
    });

    it('verkleinert über die Schaltfläche nie unter die Ausgangsgröße', () => {
      const a = zoomSchritt({ zoom: 1.2, x: 10, y: 5 }, 'raus', bereich);
      expect(a).toEqual(AUSGANG);
    });

    it('hält beim Vergrößern den betrachteten Bildpunkt in der Mitte', () => {
      const a = zoomSchritt({ zoom: 2, x: 60, y: 0 }, 'rein', bereich);
      expect(a.zoom).toBe(3);
      expect(a.x).toBeCloseTo(90);
    });
  });
});
