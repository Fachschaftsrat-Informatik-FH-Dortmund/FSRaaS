import { iosTabSymbols } from './iosTabIcons';
import { symbole } from './tabIcons';

describe('Plattformübliche iOS-Oberfläche mit Liquid Glass: Tab-Symbole', () => {
  it('führt für jeden Tab aus tabIcons.tsx ein gültiges SF-Symbol-Paar', () => {
    expect(Object.keys(iosTabSymbols).sort()).toEqual(Object.keys(symbole).sort());
    for (const key of Object.keys(symbole)) {
      expect(iosTabSymbols[key]?.default).toEqual(expect.any(String));
      expect(iosTabSymbols[key]?.selected).toEqual(expect.any(String));
    }
  });
});
