import { onlineManager, timeoutManager, useQueryClient, type QueryClient } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { writeConsent } from '@/consent/consentStore';
import { useAuth, type AuthValue } from '@/auth/AuthProvider';
import { Providers } from '@/state/Providers';
import { leseWarteschlange } from '@/state/schreibwarteschlange';
import { writeJson } from '@/storage/kv';
import { __resetBenachrichtigungEinstellungForTest } from '../benachrichtigungEinstellung';
import { berlinTag } from '../bewertungen';
import { __resetSpiegelFuerTest, BEWERTUNGS_ARTEN, readFavorites, leseSpiegel } from '../eigeneBewertungen';
import { gerichtZiel } from '../gerichtRoute';
import { GerichtScreen } from './GerichtScreen';

// Detailansicht von Ende zu Ende: echter Anbieter-Baum, echte Warteschlange und
// Spiegelung; nachgestellt sind nur Anmeldung, Token-Ablage und das Backend
// (an `fetch`, mit Konten aus dem Token).

const SCHLUESSEL = 'currywurst | pommes 1/2 (100%)';

let mockParams: Record<string, string>;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));

let mockSitzung: any = null;
let mockAnmeldungAls = 'anna';
let mockAnmeldungFehlt = false;
let mockKonfiguriert = true;
const mockToken = (sub: string) =>
  `x.${Buffer.from(JSON.stringify({ sub })).toString('base64')}.y`;
jest.mock('@/auth/oidc', () => ({
  isConfigured: () => mockKonfiguriert,
  signInInteractive: jest.fn(async () => {
    if (mockAnmeldungFehlt) throw new Error('abgebrochen');
    return {
      accessToken: mockToken(mockAnmeldungAls),
      idToken: mockToken(mockAnmeldungAls),
      refreshToken: undefined,
      expiresIn: 3600,
    };
  }),
  refreshTokens: jest.fn(),
  endSession: jest.fn(async () => {}),
}));
jest.mock('@/auth/tokenStore', () => ({
  loadSession: async () => mockSitzung,
  saveSession: async (s: unknown) => {
    mockSitzung = s;
  },
  clearSession: async () => {
    mockSitzung = null;
  },
}));

const mockErlaubt = jest.fn(async () => true);
const mockAnfragen = jest.fn(async () => true);
jest.mock('../notifications', () => ({
  benachrichtigungErlaubt: () => mockErlaubt(),
  benachrichtigungBerechtigungAnfragen: () => mockAnfragen(),
  zeigeLieblingsgerichtHinweis: jest.fn(),
}));
const mockRegistrieren = jest.fn(async () => {});
jest.mock('../registerBackgroundTask', () => ({
  lieblingsgerichtAbgleichRegistrieren: () => mockRegistrieren(),
  fuehreLieblingsgerichtAbgleichAus: jest.fn(async () => 0),
}));

// ------------------------------------------------------------- Backend

interface Zeile { id: string; konto: string; gerichtSchluessel: string; stufe: number; abgegebenAm: string }
let zeilen: Zeile[];
let anfragen: string[];
let fremde: number[];
let bewertungenKaputt: boolean;
let loeschenScheitert: boolean;
/** Hält die nächste Antwort auf GET /bewertungen zurück. */
let bremse: Promise<void> | null;

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json' },
  });
const mittel = (stufen: number[]) =>
  ({ durchschnitt: stufen.reduce((a, b) => a + b, 0) / stufen.length, anzahl: stufen.length });
const dto = (z: Zeile) =>
  ({ id: z.id, gerichtSchluessel: z.gerichtSchluessel, stufe: z.stufe, abgegebenAm: z.abgegebenAm });

async function backend(request: Request): Promise<Response> {
  const pfad = new URL(request.url).pathname.replace(/^.*?(?=\/mensen|\/bewertungen)/, '');
  const methode = request.method;
  anfragen.push(`${methode} ${pfad}`);
  const konto = (() => {
    const kopf = request.headers.get('authorization');
    return kopf ? JSON.parse(Buffer.from(kopf.split('.')[1]!, 'base64').toString()).sub : null;
  })();

  if (pfad.endsWith('/bewertungen') && pfad.startsWith('/mensen/')) {
    if (bewertungenKaputt) return json(500, { title: 'kaputt', status: 500 });
    const alle = zeilen.filter((z) => z.gerichtSchluessel === SCHLUESSEL);
    const gesamt = [...alle.map((z) => z.stufe), ...fremde];
    const heute = alle.filter((z) => berlinTag(z.abgegebenAm) === berlinTag(new Date())).map((z) => z.stufe);
    return json(200, {
      bewertungen: gesamt.length === 0 ? [] : [{
        gerichtSchluessel: SCHLUESSEL,
        gesamt: mittel(gesamt),
        heute: heute.length ? mittel(heute) : null,
      }],
    });
  }
  if (pfad.startsWith('/mensen/')) {
    return json(200, {
      gerichte: [{
        schluessel: SCHLUESSEL,
        mensaId: 'Mensa',
        bezeichnung: 'Currywurst | Pommes',
        komponenten: ['Currywurst', 'Pommes'],
        preisStudierende: 3.3,
        preisMitarbeitende: 5.4,
        preisGaeste: 6.5,
        kennzeichnungen: ['Schwein'],
        zusatzstoffe: [],
        co2Klasse: 'C',
      }],
      standAlter: { abgerufenAm: new Date().toISOString() },
    });
  }
  if (!konto) return json(401, { title: 'nein', status: 401 });
  if (pfad === '/bewertungen' && methode === 'GET') {
    const eigene = zeilen
      .filter((z) => z.konto === konto)
      .sort((a, b) => a.abgegebenAm.localeCompare(b.abgegebenAm));
    const letzte = new Map(eigene.map((z) => [z.gerichtSchluessel, dto(z)]));
    const antwort = json(200, { bewertungen: [...letzte.values()] });
    const warten = bremse;
    bremse = null;
    await warten;
    return antwort;
  }
  if (pfad === '/bewertungen' && methode === 'POST') {
    const body = await request.json();
    const id = request.headers.get('idempotency-key')!;
    const vorhanden = zeilen.find((z) => z.id === id);
    if (vorhanden) return json(200, dto(vorhanden));
    if (zeilen.some((z) => z.konto === konto && z.gerichtSchluessel === body.gerichtSchluessel &&
      berlinTag(z.abgegebenAm) === berlinTag(body.abgegebenAm))) {
      return json(409, { title: 'schon bewertet', status: 409, code: 'bereits_bewertet' });
    }
    const zeile = { id, konto, ...body };
    zeilen.push(zeile);
    return json(201, dto(zeile));
  }
  const id = pfad.split('/')[2]!;
  const zeile = zeilen.find((z) => z.id === id && z.konto === konto);
  if (methode === 'PUT') {
    if (!zeile) return json(404, { title: 'unbekannt', status: 404, code: 'bewertung_unbekannt' });
    zeile.stufe = (await request.json()).stufe;
    return json(200, dto(zeile));
  }
  if (loeschenScheitert) return json(403, { title: 'nein', status: 403 });
  if (zeile) {
    zeilen = zeilen.filter((z) => !(z.konto === konto && z.gerichtSchluessel === zeile.gerichtSchluessel &&
      z.abgegebenAm <= zeile.abgegebenAm));
  }
  return json(204);
}

const schreibzugriffe = () => anfragen.filter((a) => !a.startsWith('GET'));
const vorTagen = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const zeile = (over: Partial<Zeile>): Zeile => ({
  id: '00000000-0000-4000-8000-000000000001',
  konto: 'anna',
  gerichtSchluessel: SCHLUESSEL,
  stufe: 3,
  abgegebenAm: vorTagen(3),
  ...over,
});

// ------------------------------------------------------------- Aufbau

// Eine beim Abmelden verworfene, noch angezeigte Abfrage hinterlässt ihren
// Aufbewahrungs-Timer (7 Tage); der darf den Testlauf nicht offen halten.
const langeTimer: ReturnType<typeof setTimeout>[] = [];
timeoutManager.setTimeoutProvider<ReturnType<typeof setTimeout>>({
  setTimeout: (rueckruf, ms) => {
    const timer = setTimeout(rueckruf, ms);
    if (ms > 60_000) langeTimer.push(timer);
    return timer;
  },
  clearTimeout: (timer) => clearTimeout(timer),
  setInterval: (rueckruf, ms) => setInterval(rueckruf, ms) as unknown as ReturnType<typeof setTimeout>,
  clearInterval: (timer) => clearInterval(timer as never),
});
afterAll(() => langeTimer.forEach((timer) => clearTimeout(timer)));

let client: QueryClient;
let auth: AuthValue;
function Sonde() {
  client = useQueryClient();
  auth = useAuth();
  return null;
}

async function starte() {
  const ansicht = render(
    <Providers>
      <Sonde />
      <GerichtScreen />
    </Providers>,
  );
  await screen.findByText('Currywurst');
  return ansicht;
}

const angemeldet = (sub: string) => {
  mockSitzung = { accessToken: mockToken(sub), idToken: mockToken(sub), expiresAt: Date.now() + 3_600_000 };
};
const netz = (an: boolean) => act(async () => onlineManager.setOnline(an));
const taste = (name: string) => screen.getByRole('radio', { name });
const gewaehlt = (name: string) => taste(name).props.accessibilityState.checked;
const tippe = async (name: string) => {
  await act(async () => {
    fireEvent.press(taste(name));
  });
};
const warteschlange = () => leseWarteschlange(client, BEWERTUNGS_ARTEN);
const loescheUeberDialog = async () => {
  fireEvent.press(screen.getByRole('button', { name: 'Bewertung löschen' }));
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Löschen' }));
  });
};

beforeEach(async () => {
  await AsyncStorage.clear();
  __resetSpiegelFuerTest();
  __resetBenachrichtigungEinstellungForTest();
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(global, 'fetch').mockImplementation((r) => backend(r as Request));
  mockParams = gerichtZiel(SCHLUESSEL, 'Mensa', '2026-12-22').params;
  mockSitzung = null;
  mockAnmeldungAls = 'anna';
  mockAnmeldungFehlt = false;
  mockKonfiguriert = true;
  zeilen = [];
  anfragen = [];
  fremde = [];
  bewertungenKaputt = false;
  loeschenScheitert = false;
  bremse = null;
  onlineManager.setOnline(true);
  await writeConsent('accepted');
});

afterEach(async () => {
  cleanup();
  await act(async () => client?.clear());
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
});

describe('Detailansicht mit tagesaktueller Durchschnittsbewertung', () => {
  it('zeigt Gerichtsangaben sowie Gesamt- und Tagesbewertung getrennt', async () => {
    fremde = [1, 1, 1];
    zeilen = [zeile({ konto: 'x', stufe: 3, abgegebenAm: new Date().toISOString() })];
    await starte();

    expect(await screen.findByLabelText('Bewertung: gut, 4 Bewertungen')).toBeTruthy();
    expect(screen.getByLabelText('Bewertung: sehr gut, 1 Bewertung')).toBeTruthy();
    expect(screen.getByText('Pommes')).toBeTruthy();
    expect(screen.getByText(/Studierende 3,30 € · Mitarbeitende 5,40 € · Gäste 6,50 €/)).toBeTruthy();
    expect(screen.getByText('Schwein')).toBeTruthy();
    expect(screen.getByText('CO₂-Klasse C')).toBeTruthy();
  });

  it('nennt eine fehlende Tagesbewertung, statt eine Stufe zu zeigen', async () => {
    fremde = [2];
    await starte();
    expect(await screen.findByText('noch keine Bewertung heute')).toBeTruthy();
  });

  it('zeigt ganz ohne Bewertungen den Leerzustand', async () => {
    await starte();
    expect(await screen.findByText('Noch keine Bewertungen – sei die/der Erste!')).toBeTruthy();
  });

  it('behält bei gestörtem Abruf den Speiseplan und bietet Wiederholen an', async () => {
    bewertungenKaputt = true;
    await starte();
    expect(await screen.findByText('Bewertungen konnten nicht geladen werden.', {}, { timeout: 15000 })).toBeTruthy();
    expect(screen.getByText('Currywurst')).toBeTruthy();

    bewertungenKaputt = false;
    fremde = [2];
    fireEvent.press(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByLabelText('Bewertung: gut, 1 Bewertung')).toBeTruthy();
  });

  it('erklärt ein Gericht, das nicht (mehr) im Speiseplan steht', async () => {
    mockParams = gerichtZiel('fort', 'Mensa', '2026-12-22').params;
    render(
      <Providers>
        <Sonde />
        <GerichtScreen />
      </Providers>,
    );
    expect(await screen.findByText('Gericht nicht gefunden')).toBeTruthy();
  });
});

describe('Kontofreies Lesen, Konto nur beim Schreibpfad', () => {
  it('zeigt Bewertungen ohne Anmeldung und fragt das eigene Konto nicht ab', async () => {
    fremde = [3];
    await starte();
    expect(await screen.findByLabelText('Bewertung: sehr gut, 1 Bewertung')).toBeTruthy();
    expect(anfragen).not.toContain('GET /bewertungen');
    expect(screen.getByText('Zum Bewerten meldest du dich an.')).toBeTruthy();
  });

  it('verlangt beim Bewerten die Anmeldung und speichert danach die gewählte Stufe', async () => {
    await starte();
    await tippe('gut');
    await waitFor(() => expect(zeilen).toHaveLength(1));
    expect(zeilen[0]).toMatchObject({ konto: 'anna', stufe: 2, gerichtSchluessel: SCHLUESSEL });
  });

  it('speichert bei abgebrochener Anmeldung nichts und sagt das', async () => {
    mockAnmeldungFehlt = true;
    await starte();
    await tippe('gut');
    expect(await screen.findByText('Die Anmeldung hat nicht geklappt. Nichts wurde gespeichert.')).toBeTruthy();
    expect(schreibzugriffe()).toEqual([]);
    expect(gewaehlt('gut')).toBe(false);
  });

  it('erklärt eine nicht eingerichtete Anmeldung und sperrt die Tasten', async () => {
    mockKonfiguriert = false;
    await starte();
    expect(screen.getByText(/Die Anmeldung ist hier nicht eingerichtet/)).toBeTruthy();
    expect(taste('gut').props.accessibilityState.disabled).toBe(true);
  });

  it('verlangt vor dem Bewerten die Zustimmung zur Datenschutzerklärung', async () => {
    await writeConsent('deferred');
    angemeldet('anna');
    await starte();
    await tippe('gut');
    expect(screen.getByText('Zustimmung erforderlich')).toBeTruthy();
    expect(schreibzugriffe()).toEqual([]);
  });
});

describe('Bewertung eines Gerichts in drei Stufen', () => {
  beforeEach(() => angemeldet('anna'));

  it('speichert „sehr gut" mit dem Zahlenwert 3 und zeigt die Wahl an', async () => {
    await starte();
    await tippe('sehr gut');
    await waitFor(() => expect(zeilen.map((z) => z.stufe)).toEqual([3]));
    expect(gewaehlt('sehr gut')).toBe(true);
    // Die Übersicht wird nach der Übertragung neu geladen: Gesamt und Heute.
    await waitFor(() => expect(screen.getAllByLabelText('Bewertung: sehr gut, 1 Bewertung')).toHaveLength(2));
  });

  it('gibt an einem späteren Tag eine neue Bewertung ab', async () => {
    zeilen = [zeile({ stufe: 1 })];
    await starte();
    await waitFor(() => expect(gewaehlt('schlecht')).toBe(true));
    expect(screen.getByText(/von einem früheren Tag/)).toBeTruthy();

    await tippe('gut');
    await waitFor(() => expect(zeilen.map((z) => z.stufe)).toEqual([1, 2]));
    expect(schreibzugriffe()).toEqual(['POST /bewertungen']);
  });
});

describe('Ändern der eigenen Bewertung', () => {
  beforeEach(() => angemeldet('anna'));

  it('Am selben Tag umentscheiden: ändert die bestehende statt eine zweite anzulegen', async () => {
    await starte();
    await tippe('gut');
    await waitFor(() => expect(zeilen).toHaveLength(1));
    await tippe('schlecht');
    await waitFor(() => expect(zeilen.map((z) => z.stufe)).toEqual([1]));
    await tippe('schlecht');

    expect(schreibzugriffe()).toEqual(['POST /bewertungen', `PUT /bewertungen/${zeilen[0]!.id}`]);
    expect(gewaehlt('schlecht')).toBe(true);
  });

  it('bietet nach der Bewertung auf einem anderen Gerät an, diese zu ändern', async () => {
    await starte();
    await waitFor(() => expect(anfragen).toContain('GET /bewertungen'));
    zeilen = [zeile({ stufe: 1, abgegebenAm: new Date().toISOString() })];

    await tippe('gut');
    expect(await screen.findByText('Heute schon auf einem anderen Gerät bewertet.')).toBeTruthy();
    expect(gewaehlt('gut')).toBe(false);

    // Ohne Netz: sichtbar gescheitert, der Auftrag bleibt stehen.
    await netz(false);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Auf „gut“ ändern' }));
    });
    expect(await screen.findByText('Das hat nicht geklappt. Bitte versuche es erneut.')).toBeTruthy();
    await netz(true);

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Auf „gut“ ändern' }));
    });
    await waitFor(() => expect(zeilen.map((z) => z.stufe)).toEqual([2]));
    await waitFor(() => expect(screen.queryByText('Heute schon auf einem anderen Gerät bewertet.') === null).toBe(true));
    expect(gewaehlt('gut')).toBe(true);
  });
});

describe('Sperre einer zweiten Bewertung am selben Tag', () => {
  it('bietet bei bestehender Bewertung das Bearbeiten an, ohne ein zweites Mal abzugeben', async () => {
    angemeldet('anna');
    zeilen = [zeile({ stufe: 1, abgegebenAm: new Date().toISOString() })];
    await starte();
    await waitFor(() => expect(gewaehlt('schlecht')).toBe(true));
    await tippe('sehr gut');
    await waitFor(() => expect(zeilen.map((z) => z.stufe)).toEqual([3]));
    expect(schreibzugriffe()).toEqual([`PUT /bewertungen/${zeilen[0]!.id}`]);
  });
});

describe('Löschen der eigenen Bewertung', () => {
  beforeEach(() => angemeldet('anna'));

  it('fragt nach und nennt, dass alle eigenen Bewertungen des Gerichts entfernt werden', async () => {
    zeilen = [zeile({})];
    await starte();
    await waitFor(() => expect(gewaehlt('sehr gut')).toBe(true));
    fireEvent.press(screen.getByRole('button', { name: 'Bewertung löschen' }));
    expect(screen.getByText(/Alle deine Bewertungen dieses Gerichts werden entfernt/)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(schreibzugriffe()).toEqual([]);
  });

  it('entfernt auch frühere Bewertungen und führt das Gericht nicht mehr als Lieblingsgericht', async () => {
    zeilen = [
      zeile({ abgegebenAm: vorTagen(5) }),
      zeile({ id: '00000000-0000-4000-8000-000000000002', stufe: 2 }),
    ];
    await starte();
    await waitFor(() => expect(gewaehlt('gut')).toBe(true));
    await loescheUeberDialog();

    await waitFor(() => expect(zeilen).toEqual([]));
    await waitFor(async () => expect(await readFavorites()).toEqual([]));
    expect(gewaehlt('gut')).toBe(false);
  });

  it('nimmt eine noch nicht übertragene Bewertung zurück, ohne sie zu senden', async () => {
    await starte();
    await netz(false);
    await tippe('sehr gut');
    await waitFor(async () => expect(await readFavorites()).toEqual([SCHLUESSEL]));
    await loescheUeberDialog();
    await waitFor(async () => expect(await readFavorites()).toEqual([]));

    await netz(true);
    await waitFor(() => expect(warteschlange()).toEqual([]));
    expect(schreibzugriffe()).toEqual([expect.stringMatching(/^DELETE /)]);
    expect(zeilen).toEqual([]);
  });

  it('löscht offline auch die ältere Bewertung, wenn die neue noch wartet', async () => {
    zeilen = [zeile({ stufe: 3 })];
    await starte();
    await waitFor(() => expect(gewaehlt('sehr gut')).toBe(true));
    await netz(false);
    await tippe('gut');
    await waitFor(() => expect(gewaehlt('gut')).toBe(true));
    await loescheUeberDialog();
    await netz(true);
    await waitFor(() => expect(zeilen).toEqual([]));
  });

  it('holt nach endgültigem Fehlschlag den Serverstand zurück und zeigt den Fehler', async () => {
    zeilen = [zeile({})];
    loeschenScheitert = true;
    await starte();
    await waitFor(() => expect(gewaehlt('sehr gut')).toBe(true));
    await loescheUeberDialog();

    expect(await screen.findByText('Das Löschen hat nicht geklappt.')).toBeTruthy();
    await waitFor(() => expect(gewaehlt('sehr gut')).toBe(true));
    await waitFor(async () => expect(await readFavorites()).toEqual([SCHLUESSEL]));
  });
});

describe('Gerätelokale Spiegelung der eigenen Bewertungen', () => {
  beforeEach(() => angemeldet('anna'));

  it('Abmeldung löscht die Spiegelung', async () => {
    zeilen = [zeile({})];
    await starte();
    await waitFor(async () => expect(await readFavorites()).toEqual([SCHLUESSEL]));
    await act(async () => auth.signOut());
    await waitFor(async () => expect(await readFavorites()).toEqual([]));
    expect(await AsyncStorage.getItem('fb4:eigeneBewertungen')).toBeNull();
    expect(gewaehlt('sehr gut')).toBe(false);
  });

  it('Letzte Bewertung zählt: eine spätere Stufe ersetzt „sehr gut"', async () => {
    zeilen = [zeile({})];
    await starte();
    await waitFor(async () => expect(await readFavorites()).toEqual([SCHLUESSEL]));
    await tippe('gut');
    await waitFor(() => expect(zeilen).toHaveLength(2));
    await waitFor(async () => expect(await readFavorites()).toEqual([]));
  });

  it('lässt sich von einem vor der Übertragung gestarteten Abruf nicht überschreiben', async () => {
    let los = () => {};
    bremse = new Promise<void>((r) => {
      los = r;
    });
    await starte();
    await waitFor(() => expect(anfragen).toContain('GET /bewertungen'));
    await tippe('sehr gut');
    await waitFor(() => expect(zeilen).toHaveLength(1));
    await waitFor(() => expect(warteschlange()).toEqual([]));
    await act(async () => los());

    await waitFor(async () => expect((await leseSpiegel()).bewertungen[SCHLUESSEL]?.stufe).toBe(3));
    expect(gewaehlt('sehr gut')).toBe(true);
  });

  it('entfernt den früheren Stern-Merker', async () => {
    await writeJson('favoriteDishes', [{ schluessel: 'alt' }]);
    expect(await readFavorites()).toEqual([]);
    expect(await AsyncStorage.getItem('fb4:favoriteDishes')).toBeNull();
  });
});

describe('Offline-Warteschlange für Schreibvorgänge', () => {
  it('überträgt eine offline abgegebene Bewertung nach einem Neustart mit ursprünglichem Zeitpunkt', async () => {
    angemeldet('anna');
    const ansicht = await starte();
    await netz(false);
    await tippe('sehr gut');
    expect(await screen.findByText('Wird übertragen, sobald du wieder Netz hast.')).toBeTruthy();
    expect(gewaehlt('sehr gut')).toBe(true);
    const ausgeloest = warteschlange()[0]!.auftrag;
    // Der Persister schreibt gedrosselt.
    await act(async () => new Promise((r) => setTimeout(r, 1200)));
    ansicht.unmount();
    const alter = client;
    alter.unmount();

    // Neustart ohne Netz: Die Spiegelung führt das Lieblingsgericht weiter.
    __resetSpiegelFuerTest();
    expect(await readFavorites()).toEqual([SCHLUESSEL]);
    expect(zeilen).toEqual([]);

    onlineManager.setOnline(true);
    await starte();
    await waitFor(() => expect(zeilen).toHaveLength(1), { timeout: 5000 });
    expect(zeilen[0]).toMatchObject({ id: ausgeloest.id, abgegebenAm: ausgeloest.eingereihtAm, stufe: 3 });
    expect(schreibzugriffe()).toEqual(['POST /bewertungen']);
    // Die Timer des ersten Clients nicht offen lassen.
    alter.clear();
  });
});

describe('Wartende Bewertungen gehören zum Konto', () => {
  beforeEach(() => angemeldet('anna'));

  const laufeAb = () =>
    act(async () => {
      mockSitzung.expiresAt = 0;
      await auth.getAccessToken();
    });

  it('behält wartende Bewertung und Spiegelung, wenn die Sitzung nur abläuft', async () => {
    await starte();
    await netz(false);
    await tippe('sehr gut');
    await laufeAb();

    expect(auth.status).toBe('signed-out');
    expect(warteschlange()).toHaveLength(1);
    expect(await readFavorites()).toEqual([SCHLUESSEL]);
  });

  it('überträgt nicht unter einem anderen Konto und zeigt die Bewertung als fehlgeschlagen', async () => {
    await starte();
    await netz(false);
    await tippe('sehr gut');
    await laufeAb();
    mockAnmeldungAls = 'bert';
    await act(async () => auth.signIn());
    await netz(true);

    expect(await screen.findByText(/mit einem anderen Konto bewertet/)).toBeTruthy();
    expect(schreibzugriffe()).toEqual([]);
    expect(gewaehlt('sehr gut')).toBe(false);
    expect(await readFavorites()).toEqual([]);
  });

  it('verwirft beim Abmelden die wartende Bewertung', async () => {
    await starte();
    await netz(false);
    await tippe('sehr gut');
    await act(async () => auth.signOut());
    expect(warteschlange()).toEqual([]);
    await netz(true);
    await act(async () => new Promise((r) => setTimeout(r, 50)));

    expect(schreibzugriffe()).toEqual([]);
    expect(await readFavorites()).toEqual([]);
  });
});

describe('Lieblingsgericht aus Höchstbewertung', () => {
  beforeEach(() => angemeldet('anna'));

  it('führt das Gericht als Lieblingsgericht, weist darauf hin und richtet die Benachrichtigung ein', async () => {
    mockErlaubt.mockResolvedValueOnce(false);
    await starte();
    await tippe('sehr gut');

    expect(await screen.findByText(/Das ist ein Lieblingsgericht/)).toBeTruthy();
    await waitFor(() => expect(mockRegistrieren).toHaveBeenCalled());
    expect(mockAnfragen).toHaveBeenCalled();
    expect(await readFavorites()).toEqual([SCHLUESSEL]);
  });

  it('sagt, wenn Benachrichtigungen aus sind', async () => {
    mockErlaubt.mockResolvedValueOnce(false);
    mockAnfragen.mockResolvedValueOnce(false);
    await starte();
    await tippe('sehr gut');
    expect(await screen.findByText('Benachrichtigungen sind aus')).toBeTruthy();
    expect(mockRegistrieren).not.toHaveBeenCalled();
  });

  it('fragt bei abgeschaltetem Schalter keine Berechtigung an', async () => {
    await writeJson('favoriteDishNotification', 'aus');
    mockErlaubt.mockResolvedValueOnce(false);
    await starte();
    await tippe('sehr gut');
    await waitFor(() => expect(zeilen).toHaveLength(1));
    expect(mockAnfragen).not.toHaveBeenCalled();
    expect(mockRegistrieren).not.toHaveBeenCalled();
  });

  it('richtet im Web keine Benachrichtigung ein', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await starte();
    await tippe('sehr gut');
    await waitFor(() => expect(zeilen).toHaveLength(1));
    expect(mockRegistrieren).not.toHaveBeenCalled();
  });
});

describe('Entfernen aus Lieblingsgerichten bei Rücknahme der Höchstbewertung', () => {
  it('führt das Gericht nach dem Herabsetzen nicht mehr als Lieblingsgericht', async () => {
    angemeldet('anna');
    await starte();
    await tippe('sehr gut');
    await waitFor(async () => expect(await readFavorites()).toEqual([SCHLUESSEL]));
    await tippe('schlecht');
    await waitFor(async () => expect(await readFavorites()).toEqual([]));
  });
});
