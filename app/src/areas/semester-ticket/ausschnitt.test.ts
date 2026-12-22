import { darstellungFuer, type TicketGeometrie } from './ausschnitt';

// A4 in PDF-Punkten.
const pdfA4: TicketGeometrie = { art: 'pdf', seiteBreitePt: 595, seiteHoehePt: 842 };

describe('Serverseitig gepflegter Bildausschnitt', () => {
  it('rechnet die gepflegten Kanten in PDF-Punkten in Seitenanteile um', () => {
    const d = darstellungFuer(pdfA4, { links: 71, oben: 65, rechts: 314, unten: 218 });
    expect(d.modus).toBe('ausschnitt');
    if (d.modus !== 'ausschnitt') return;
    expect(d.x).toBeCloseTo(71 / 595);
    expect(d.y).toBeCloseTo(65 / 842);
    expect(d.breite).toBeCloseTo((314 - 71) / 595);
    expect(d.hoehe).toBeCloseTo((218 - 65) / 842);
  });

  it('wendet einen geänderten Ausschnitt auf dasselbe hinterlegte Ticket an, ohne Neuimport', () => {
    const vorher = darstellungFuer(pdfA4, { links: 0, oben: 0, rechts: 300, unten: 200 });
    const nachher = darstellungFuer(pdfA4, { links: 100, oben: 50, rechts: 400, unten: 250 });
    expect(vorher).not.toEqual(nachher);
    expect(nachher).toMatchObject({ modus: 'ausschnitt' });
  });

  it('nimmt einen Ausschnitt an, der genau bis an den Seitenrand reicht', () => {
    expect(darstellungFuer(pdfA4, { links: 0, oben: 0, rechts: 595, unten: 842 }).modus).toBe(
      'ausschnitt',
    );
  });
});

describe('Vollständige Anzeige bei unerwartetem Fahrausweis-Aufbau', () => {
  it('zeigt die ganze Seite, wenn der Ausschnitt über den Seitenrand hinausreicht', () => {
    // Etwa ein Ausschnitt für A4, angewendet auf ein kleineres Seitenformat.
    const a5: TicketGeometrie = { art: 'pdf', seiteBreitePt: 420, seiteHoehePt: 595 };
    expect(darstellungFuer(a5, { links: 71, oben: 65, rechts: 500, unten: 218 })).toEqual({
      modus: 'gesamt',
      grund: 'ausserhalb',
    });
  });

  it('zeigt die ganze Seite bei negativen Kanten', () => {
    expect(darstellungFuer(pdfA4, { links: -5, oben: 10, rechts: 100, unten: 100 })).toEqual({
      modus: 'gesamt',
      grund: 'ausserhalb',
    });
  });

  it('zeigt die ganze Seite, wenn der Ausschnitt nicht gepflegt ist (alle Kanten 0)', () => {
    expect(darstellungFuer(pdfA4, { links: 0, oben: 0, rechts: 0, unten: 0 })).toEqual({
      modus: 'gesamt',
      grund: 'nichtGepflegt',
    });
  });

  it('zeigt die ganze Seite, wenn keine Ausschnitts-Angabe vorliegt (offline ohne Stammdaten)', () => {
    expect(darstellungFuer(pdfA4, undefined)).toEqual({ modus: 'gesamt', grund: 'nichtGepflegt' });
    expect(darstellungFuer(pdfA4, null)).toEqual({ modus: 'gesamt', grund: 'nichtGepflegt' });
  });

  it('zeigt die ganze Seite bei einem Ausschnitt ohne Fläche', () => {
    expect(darstellungFuer(pdfA4, { links: 100, oben: 100, rechts: 100, unten: 300 })).toEqual({
      modus: 'gesamt',
      grund: 'keineFlaeche',
    });
    expect(darstellungFuer(pdfA4, { links: 100, oben: 300, rechts: 200, unten: 100 })).toEqual({
      modus: 'gesamt',
      grund: 'keineFlaeche',
    });
  });

  it('zeigt ein als Bild importiertes Ticket immer vollständig', () => {
    expect(
      darstellungFuer({ art: 'bild' }, { links: 71, oben: 65, rechts: 314, unten: 218 }),
    ).toEqual({ modus: 'gesamt', grund: 'bild' });
  });

  it('zeigt die ganze Seite, wenn das Seitenmaß fehlt oder unbrauchbar ist', () => {
    expect(
      darstellungFuer({ art: 'pdf', seiteBreitePt: 0, seiteHoehePt: 842 }, { links: 1, oben: 1, rechts: 2, unten: 2 }),
    ).toEqual({ modus: 'gesamt', grund: 'nichtGepflegt' });
  });
});
