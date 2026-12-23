import { darkColors, lightColors } from './tokens';

const anteil = (hex: string, i: number) => {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const helligkeit = (hex: string) => 0.2126 * anteil(hex, 1) + 0.7152 * anteil(hex, 3) + 0.0722 * anteil(hex, 5);
const kontrast = (a: string, b: string) => {
  const [hell, dunkel] = [helligkeit(a), helligkeit(b)].sort((x, y) => y - x) as [number, number];
  return (hell + 0.05) / (dunkel + 0.05);
};

describe.each([
  ['hell', lightColors],
  ['dunkel', darkColors],
])('Lesbare Schrift in und auf der Akzentfarbe (%s)', (_name, c) => {
  it.each([
    ['Schrift auf Akzentfläche', c.onAccent, c.accent],
    ['Akzentschrift auf Grund', c.accentText, c.background],
    ['Akzentschrift auf Fläche', c.accentText, c.surface],
    ['gedämpfte Schrift auf Grund', c.textMuted, c.background],
    ['gedämpfte Schrift auf Fläche', c.textMuted, c.surface],
    ['Warnfarbe auf Grund', c.danger, c.background],
  ])('%s erreicht 4,5:1', (_was, vorn, hinten) => {
    expect(kontrast(vorn, hinten)).toBeGreaterThanOrEqual(4.5);
  });
});
