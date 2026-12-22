import { dekodiere, gerichtZiel, kodiere } from './gerichtRoute';

describe('Detailansicht mit tagesaktueller Durchschnittsbewertung', () => {
  it.each(['a | b', 'halb 1/2', 'milch 3,5%', 'wert %20 ~x', 'käse & ei? #1 +'])(
    'erhält den Schlüssel %s auch nach weiterem Dekodieren',
    (schluessel) => {
      let uebertragen = gerichtZiel(schluessel, 'Mensa', '2026-12-22').params.schluessel;
      expect(uebertragen).not.toContain('%');
      uebertragen = decodeURIComponent(decodeURIComponent(uebertragen));
      expect(dekodiere(uebertragen)).toBe(schluessel);
    },
  );

  it('meldet eine fehlende oder verfälschte Angabe als nicht vorhanden', () => {
    expect(dekodiere(undefined)).toBeNull();
    expect(dekodiere('~zz')).toBeNull();
    expect(dekodiere(kodiere('x'))).toBe('x');
  });
});
