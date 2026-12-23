import de from '@/i18n/de.json';
import en from '@/i18n/en.json';

const texte = (baum: object): string[] =>
  Object.values(baum).flatMap((wert) => (typeof wert === 'string' ? [wert] : texte(wert as object)));

describe('Verständliche Bezeichnungen in der Einrichtung', () => {
  it('zeigt in keiner Sprache den internen Begriff „Endpunkt"', () => {
    expect(texte(de).filter((t) => /endpunkt/i.test(t))).toEqual([]);
    expect(texte(en).filter((t) => /endpoint/i.test(t))).toEqual([]);
  });

  it('fordert ohne Einrichtung auf, den Studiengang zu wählen', () => {
    expect(de.schedule.kurseKeineEinrichtungHinweis).toContain('Studiengang');
    expect(de.schedule.endpunkteSucheLabel).toContain('Studiengang');
  });
});
