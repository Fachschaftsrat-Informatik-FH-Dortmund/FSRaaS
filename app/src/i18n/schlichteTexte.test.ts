import de from './de.json';
import en from './en.json';

// Requirement „Schlichte Nutzertexte" (Capability `ux-and-theming`)

function eintraege(obj: object, pfad = ''): [string, string][] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'string' ? [[`${pfad}${k}`, v] as [string, string]] : eintraege(v as object, `${pfad}${k}.`));
}

describe('Schlichte Nutzertexte', () => {
  it.each([['de', de], ['en', en]] as const)('%s: keine Gedankenstriche als Satzbau und keine Technikbegriffe', (_sprache, texte) => {
    const verstoesse = eintraege(texte).filter(([, text]) => /—|\b(Backend|Endpunkt|Endpoint|Payload)/i.test(text));
    expect(verstoesse).toEqual([]);
  });
});
