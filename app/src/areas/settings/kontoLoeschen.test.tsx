import { Platform } from 'react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { useAuth } from '@/auth/AuthProvider';
import { oeffneKontoLoeschseite } from '@/auth/oidc';
import { AppError } from '@/errors/AppError';
import i18n from '@/i18n';
import { geschuetzteApi } from '@/net/geschuetzt';
import { raeumeEigeneDatenBeimAbmelden } from '@/state/abmeldung';
import { ThemeProvider } from '@/theme';
import { KontoLoeschen } from './ui/KontoLoeschen';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/auth/oidc', () => ({
  ANMELDUNG_ABGEBROCHEN: 'admin.signInCancelled',
  oeffneKontoLoeschseite: jest.fn(),
}));
jest.mock('@/net/geschuetzt', () => ({ geschuetzteApi: { DELETE: jest.fn() } }));
jest.mock('@/state/abmeldung', () => ({ raeumeEigeneDatenBeimAbmelden: jest.fn() }));

const ablauf: string[] = [];
const schritt = <T,>(name: string, ergebnis: () => Promise<T>) => jest.fn(() => {
  ablauf.push(name);
  return ergebnis();
});
const seite = oeffneKontoLoeschseite as jest.Mock;
const trennen = geschuetzteApi.DELETE as jest.Mock;
const raeumen = raeumeEigeneDatenBeimAbmelden as jest.Mock;

let auth: Record<string, unknown>;

function melde(an: Record<string, unknown> = {}) {
  auth = {
    status: 'signed-in',
    roles: [],
    erneutAnmelden: schritt('anmelden', async () => true),
    sitzungGilt: schritt('pruefen', async () => true),
    verwerfeSitzung: schritt('verwerfen', async () => {}),
    ...an,
  };
  (useAuth as jest.Mock).mockImplementation(() => auth);
}

beforeEach(async () => {
  ablauf.length = 0;
  jest.clearAllMocks();
  melde();
  seite.mockImplementation(schritt('seite', async () => true));
  trennen.mockImplementation(schritt('trennen', async () => ({ response: { ok: true, status: 204 } })));
  raeumen.mockImplementation(schritt('warteschlange', async () => {}));
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await i18n.changeLanguage('de');
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
});

const oberflaeche = () => (
  <QueryClientProvider client={new QueryClient()}>
    <ThemeProvider>
      <KontoLoeschen />
    </ThemeProvider>
  </QueryClientProvider>
);

const t = (schluessel: string, werte?: Record<string, string>) => i18n.t(`kontoLoeschen.${schluessel}`, werte);

function frage() {
  render(oberflaeche());
  fireEvent.press(screen.getByRole('button', { name: t('aktion') }));
}
async function bestaetige(erwartet: string) {
  frage();
  fireEvent.press(screen.getByRole('button', { name: t('weiter') }));
  expect(await screen.findByText(erwartet)).toBeTruthy();
}

describe('Einstiegspunkt zur Kontolöschung', () => {
  it('Rückfrage nennt die Folgen, ohne schon etwas auszulösen', () => {
    frage();
    expect(screen.getByText(t('frage'))).toBeTruthy();
    expect(ablauf).toEqual([]);
  });

  it('Rückfrage abgebrochen: alles bleibt unverändert', () => {
    frage();
    fireEvent.press(screen.getByRole('button', { name: i18n.t('common.cancel') }));
    expect(screen.queryByText(t('frage')) === null).toBe(true);
    expect(ablauf).toEqual([]);
  });

  it('Nicht angemeldet: kein Einstiegspunkt', () => {
    melde({ status: 'signed-out' });
    render(oberflaeche());
    expect(screen.queryByRole('button') === null).toBe(true);
  });

  it('erscheint nicht im Web-Export der Verwaltung', () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    render(oberflaeche());
    expect(screen.queryByRole('button') === null).toBe(true);
  });

  it('Ohne Verbindung: lehnt ab, statt einzureihen', async () => {
    onlineManager.setOnline(false);
    await bestaetige(t('fehler', { grund: i18n.t('error.offline') }));
    expect(ablauf).toEqual([]);
  });

  it('hat jeden Text auf Deutsch und Englisch', () => {
    const de = i18n.getResourceBundle('de', 'translation').kontoLoeschen;
    const en = i18n.getResourceBundle('en', 'translation').kontoLoeschen;
    expect(Object.keys(en)).toEqual(Object.keys(de));
  });
});

describe('Löschung personenbezogener Daten auf Antrag', () => {
  it('Konto mit Verwaltungsrolle: Rückfrage nennt das Verwaltungsprotokoll', () => {
    melde({ roles: ['fsr-redaktion'] });
    frage();
    expect(screen.getByText(`${t('frage')}\n\n${t('frageVerwaltung')}`)).toBeTruthy();
  });
});

describe('Kontolöschung beim Identitätsanbieter', () => {
  it('Löschung bestätigt: meldet neu an, trennt, öffnet die Löschseite und beendet die Sitzung', async () => {
    await bestaetige(t('geloescht'));
    expect(ablauf).toEqual(['anmelden', 'warteschlange', 'trennen', 'seite', 'verwerfen']);
    expect(trennen).toHaveBeenCalledWith('/konto/daten');
  });

  it('zeigt das Ergebnis auch, nachdem die Abmeldung den Einstiegspunkt entfernt hat', async () => {
    melde({ verwerfeSitzung: async () => { auth = { ...auth, status: 'signed-out' }; } });
    await bestaetige(t('geloescht'));
    expect(screen.queryByRole('button', { name: t('aktion') }) === null).toBe(true);
  });

  it('meldet die Löschung auch, wenn das Aufräumen auf dem Gerät scheitert', async () => {
    melde({ verwerfeSitzung: async () => { throw new Error('Speicher'); } });
    await bestaetige(t('geloescht'));
  });

  it('Anmeldung mit einem anderen Konto: bricht ab, ohne etwas zu verändern', async () => {
    melde({ erneutAnmelden: schritt('anmelden', async () => false) });
    await bestaetige(t('anderesKonto'));
    expect(ablauf).toEqual(['anmelden']);
  });

  it('Anmeldung abgebrochen: schließt den Dialog, nichts ist verändert', async () => {
    melde({
      erneutAnmelden: schritt('anmelden', async () => {
        throw new AppError({ kind: 'auth', message: 'admin.signInCancelled', retryable: true });
      }),
    });
    frage();
    fireEvent.press(screen.getByRole('button', { name: t('weiter') }));
    await waitFor(() => expect(screen.queryByText(t('laeuft')) === null).toBe(true));
    expect(screen.queryByText(t('frage')) === null).toBe(true);
    expect(ablauf).toEqual(['anmelden']);
  });

  it('Trennen der Bewertungen gescheitert: öffnet die Löschseite nicht und lässt wiederholen', async () => {
    trennen.mockImplementationOnce(async () => ({ response: { ok: false, status: 503 }, error: undefined }));
    await bestaetige(t('fehler', { grund: i18n.t('error.server') }));
    expect(seite).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole('button', { name: i18n.t('common.retry') }));
    expect(await screen.findByText(t('geloescht'))).toBeTruthy();
  });

  it('Löschseite ohne Bestätigung geschlossen: Konto besteht, Ablauf erneut möglich', async () => {
    seite.mockImplementationOnce(schritt('seite', async () => false));
    await bestaetige(t('besteht'));
    expect(ablauf).toEqual(['anmelden', 'warteschlange', 'trennen', 'seite', 'pruefen']);

    fireEvent.press(screen.getByRole('button', { name: t('erneut') }));
    expect(await screen.findByText(t('geloescht'))).toBeTruthy();
  });

  it.each([
    ['abgelehnt', async () => false],
    ['nicht erreichbar', async () => { throw new AppError({ kind: 'offline', message: 'error.offline', retryable: true }); }],
  ])('Ergebnis nicht feststellbar: Sitzung %s', async (_, sitzungGilt) => {
    seite.mockImplementation(async () => false);
    melde({ sitzungGilt });
    await bestaetige(t('unklar'));
  });
});
