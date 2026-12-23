import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { quelldateienUnter } from '@/testing/quelldateien';

// Capability `ux-and-theming`: Die Gestaltungsregeln gelten für den ganzen
// Quelltext, deshalb prüft sie ein Test über alle Dateien statt je Ansicht.

/** Emojis, Dingbats, geometrische Zeichen und Pfeile, die Schriftzeichen statt Symbole wären. */
const SCHMUCKZEICHEN = /[\u2190-\u2211\u2213-\u23FF\u25A0-\u27BF\u2B00-\u2BFF]|[\uD83C-\uD83E][\uDC00-\uDFFF]/;

const ohneKommentare = (quelle: string) =>
  quelle.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const WURZEL = join(__dirname, '..', '..');
const dateien = [
  ...quelldateienUnter(join(WURZEL, 'src'), /(?<!\.test|\.d)\.(tsx?|json)$/),
  ...quelldateienUnter(join(WURZEL, 'app'), /\.tsx$/),
]
  .filter((pfad) => !/lizenz|[\\/]testing[\\/]/i.test(pfad))
  .map((pfad) => ({ pfad: pfad.replaceAll('\\', '/'), inhalt: readFileSync(pfad, 'utf8') }));

function treffer(muster: RegExp, erlaubt: readonly string[] = []): string[] {
  return dateien
    .filter((d) => !erlaubt.some((e) => d.pfad.endsWith(e)))
    .flatMap((d) =>
      ohneKommentare(d.inhalt)
        .split('\n')
        .filter((z) => muster.test(z))
        .map((z) => `${d.pfad}: ${z.trim()}`),
    );
}

describe('Symbole aus einem Symbolsatz statt Emojis', () => {
  it('kein Emoji und kein Schriftzeichen als Symbol im Quelltext oder in den Texten', () => {
    expect(dateien.length).toBeGreaterThan(100);
    expect(treffer(SCHMUCKZEICHEN)).toEqual([]);
  });
});

describe('Kantige Flächen ohne Schmuck', () => {
  it('Eckenradien kommen aus RADIUS', () => {
    // Ausnahmen: runde Marken in `Bedienelemente`, Glasformen von iOS (`…Ios`-Stile).
    const ohneIos = (z: string) => !/Ios: \{/.test(z);
    expect(treffer(/borderRadius:(?! *RADIUS\.)/, ['ui/Bedienelemente.tsx']).filter(ohneIos)).toEqual([]);
  });

  it('keine Schatten', () => {
    expect(treffer(/shadow(Color|Offset|Opacity|Radius)|elevation:|boxShadow/)).toEqual([]);
  });
});

describe('Lesbare Schrift in und auf der Akzentfarbe', () => {
  it('Schrift und Symbole auf dem Grund nutzen accentText, nicht accent', () => {
    const farbeAmText = /(?<![A-Za-z])color(: |=\{)[^,}]*colors\.accent(?![A-Za-z])/;
    expect(treffer(farbeAmText).filter((z) => !z.includes('<ActivityIndicator'))).toEqual([]);
  });
});

describe('Eingabehinweise von Eingaben unterscheidbar', () => {
  it('Eingaben und Schalter kommen aus den gemeinsamen Bedienelementen', () => {
    expect(treffer(/<(TextInput|Switch)\b/, ['ui/Bedienelemente.tsx'])).toEqual([]);
  });
});
