import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppState, PanResponder, RefreshControl, type AppStateStatus } from 'react-native';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { AppError } from '@/errors/AppError';
import { ThemeProvider } from '@/theme';
import { CanteenScreen } from './CanteenScreen';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
}));

let mockSelection: any;
let mockPlaene: Record<string, any>;
let mockVerzeichnisse: any;
let mockGroup: 'student' | 'staff' | 'guest';
let mockCodes: string[];
let mockLimit: number | null;
let mockStufen: Record<string, number>;
let mockUebersichten: Map<string, any>;


// Öffnungsangaben kommen seit der Ablösung von INT-015 aus der Schnittstelle
// (Requirement „Öffnungszeiten je Mensa und Wochentag"), nicht mehr aus den
// Stammdaten. Sie entscheiden auch über „geöffnet oder geschlossen"; das Fehlen
// von Gerichten tut es nicht mehr. Der Wochenplan führt alle sieben Tage gleich,
// damit die Erwartungen unabhängig vom angezeigten Datum gelten.
const wochenplanMit = (zeit: string, weiteres: Record<string, unknown> = {}) => {
  const [oeffnet, schliesst] = zeit.split(' - ');
  return {
    wochenplan: [1, 2, 3, 4, 5, 6, 7].map((wochentag) => ({
      wochentag,
      geoeffnet: true,
      oeffnet,
      schliesst,
      ...weiteres,
    })),
    vorausschau: [],
    schliesstage: [],
  };
};

/** Mensa, die die Schnittstelle an jedem Tag als geschlossen führt. */
const immerGeschlossen = (
  tagesangaben: Record<string, unknown> = {},
  schliesstage: unknown[] = [],
) => ({
  wochenplan: [1, 2, 3, 4, 5, 6, 7].map((wochentag) => ({
    wochentag,
    geoeffnet: false,
    ...tagesangaben,
  })),
  vorausschau: [],
  schliesstage,
});

let mockOeffnung: Record<string, any>;

const mockMensen = [
  {
    id: 'Mensa',
    name: 'Hauptmensa',
    standardAuswahl: true,
    reihenfolge: 10,
  },
  {
    id: 'Sued',
    name: 'Mensa Süd',
    standardAuswahl: false,
    reihenfolge: 20,
  },
];

let mockPreset: any;
const mockPresetSpies = {
  waehle: jest.fn(),
  stelleEin: jest.fn(),
  speichereEigenes: jest.fn(),
  benenneUm: jest.fn(),
  loesche: jest.fn(),
};
jest.mock('../sortierPreset', () => ({
  useSortierGruppierung: () => ({
    aktiv: mockPreset,
    istEntwurf: false,
    presets: [],
    loaded: true,
    ...mockPresetSpies,
  }),
}));

jest.mock('../selection', () => ({ useCanteenSelection: () => mockSelection }));
const mockBewertungenNeuLaden = jest.fn();
jest.mock('../bewertungen', () => ({
  useBewertungen: () => ({ karte: mockUebersichten, neuLaden: () => mockBewertungenNeuLaden() }),
  useEigeneStufen: () => mockStufen,
  useEigeneBewertungenAbgleich: () => ({ fehler: false, neuLaden: jest.fn() }),
}));
jest.mock('../priceGroup', () => ({
  usePriceGroup: () => ({ group: mockGroup, loaded: true, setGroup: jest.fn() }),
}));
jest.mock('../intolerances', () => ({
  useIntolerances: () => ({ codes: mockCodes, loaded: true, toggle: jest.fn(), clear: jest.fn() }),
}));
jest.mock('../priceLimit', () => ({
  PREIS_MIN: 1,
  PREIS_MAX: 10,
  usePriceLimit: () => ({ limit: mockLimit, loaded: true, erhoehen: jest.fn(), senken: jest.fn(), clear: jest.fn() }),
}));
jest.mock('../api', () => ({
  apiSprache: () => 'de',
  speiseplanQueryOptions: (id: string, datum: string) => ({
    queryKey: ['speiseplan', id, datum, 'de'],
    queryFn: async () => ({ gerichte: [], standAlter: {} }),
  }),
  useMensen: () => ({ mensen: mockMensen, istAusgangsbestand: false, query: {} }),
  useOeffnungsangaben: (ids: string[]) => ids.map((id) => ({ data: mockOeffnung[id] })),
  useMensaVerzeichnisse: () => mockVerzeichnisse,
  useSpeisepläne: (ids: string[]) => ids.map((id) => mockPlaene[id] ?? leer()),
}));
jest.mock('../registerBackgroundTask', () => ({
  nachholenBeimAppStart: jest.fn(() => Promise.resolve()),
  richteAbgleichFuerBestandEin: jest.fn(() => Promise.resolve(true)),
}));

const gericht = (over: Partial<Record<string, unknown>> = {}) => ({
  schluessel: 'bolognese',
  kategorie: 'Menü 1',
  bezeichnung: 'Bolognese',
  preisStudierende: 3.3,
  preisMitarbeitende: 5.4,
  preisGaeste: 6.5,
  zusatzstoffe: ['Weizen'],
  kennzeichnungen: ['Vegan'],
  ...over,
});

function qr(
  gerichte: unknown[] | undefined,
  over: Partial<Record<string, unknown>> = {},
  naechsteOeffnung: string | null = null,
) {
  return {
    data:
      gerichte === undefined
        ? undefined
        : { gerichte, standAlter: { abgerufenAm: new Date().toISOString() }, naechsteOeffnung },
    isPending: false,
    isError: false,
    isFetching: false,
    isStale: false,
    error: null,
    dataUpdatedAt: Date.now(),
    refetch: jest.fn(() => Promise.resolve()),
    ...over,
  };
}

const leer = () => qr([]);
const VERSTECKT = { includeHiddenElements: true };

let client: QueryClient;

// Der Bildschirm leitet den angezeigten Tag aus `isoHeute()` ab, und
// `oeffnungszeitFuer` liefert an Samstagen und Sonntagen bewusst keine
// Öffnungszeit (MENSA-F-042). Ohne feste Uhr hingen die Erwartungen dieser
// Datei am Wochentag des Testlaufs: an Wochenenden rot, sonst grün.
//
// Festgehalten wird ausschließlich `Date`. Alle Zeitgeber bleiben echt, damit
// `waitFor` und TanStack Query unverändert arbeiten.
const MONTAG = new Date(2026, 8, 7, 12, 0, 0);

beforeAll(() => {
  jest.useFakeTimers({
    now: MONTAG,
    doNotFake: [
      'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
      'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask',
      'performance', 'requestAnimationFrame', 'cancelAnimationFrame',
      'requestIdleCallback', 'cancelIdleCallback', 'hrtime',
    ],
  });
});

afterAll(() => {
  jest.useRealTimers();
});

beforeEach(() => {
  jest.clearAllMocks();
  mockStufen = {};
  mockUebersichten = new Map();
  mockSelection = { ids: ['Mensa'], loaded: true, toggle: jest.fn(), move: jest.fn() };
  mockPlaene = { Mensa: qr([gericht()]) };
  mockOeffnung = {
    Mensa: wochenplanMit('11:30 - 14:45'),
    Sued: wochenplanMit('12:00 - 14:00'),
  };
  mockVerzeichnisse = { data: { kategorien: [], zusatzstoffe: [], kennzeichnungen: [] } };
  mockGroup = 'student';
  mockCodes = [];
  mockLimit = null;
  // Voreinstellung „Mensa, günstigstes zuerst": nach Mensa gegliedert,
  // Auswahlreihenfolge, Gerichte aufsteigend nach Preis.
  mockPreset = {
    id: 'mensa-guenstigstes',
    eigen: false,
    gruppierung: 'mensa',
    gruppenreihenfolge: { kriterium: 'reihenfolge', richtung: 'auf' },
    gerichteSortierung: { kriterium: 'preis', richtung: 'auf' },
  };
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } },
  });
});

afterEach(() => {
  cleanup();
  client.clear();
  client.unmount();
});

function renderScreen() {
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <CanteenScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('MENSA-F-020 Leerzustand ohne gewählte Mensa verweist auf die Auswahl', () => {
  it('zeigt den Hinweis und Schaltflächen für Auswahl und Alle-Mensen-Ansicht', () => {
    mockSelection = { ids: [], loaded: true, toggle: jest.fn(), move: jest.fn() };
    renderScreen();
    expect(screen.getByText('Noch keine Mensa gewählt')).toBeTruthy();
    expect(screen.getByText('Mensen auswählen')).toBeTruthy();
    expect(screen.getByText('Alle Mensen anzeigen')).toBeTruthy();
  });
});

describe('MENSA-F-010 / MENSA-F-030 / MENSA-F-220 Gerichte des Tages mit dem Preis der eigenen Preisgruppe', () => {
  it('zeigt Bezeichnung, Kennzeichnung, genau einen Preis und Zusatzstoffe', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText('Vegan')).toBeTruthy();
    expect(screen.getByText('3,30 €')).toBeTruthy();
    expect(screen.getByText('Studierende')).toBeTruthy();
    expect(screen.queryByText(/6,50/)).toBeNull();
    expect(screen.getByText(/Zusatzstoffe: Weizen/)).toBeTruthy();
  });

  it('zeigt für Mitarbeitende den Mitarbeitenden-Preis', async () => {
    mockGroup = 'staff';
    renderScreen();
    await waitFor(() => expect(screen.getByText('5,40 €')).toBeTruthy());
    expect(screen.getByText('Mitarbeitende')).toBeTruthy();
  });
});

describe('Gerichtsbezeichnung nach Komponenten gegliedert', () => {
  it('zeigt bei mehreren Komponenten die erste hervorgehoben und die weiteren darunter, nicht als eine Zeile mit Trennzeichen', async () => {
    mockPlaene = {
      Mensa: qr([
        gericht({
          bezeichnung: 'Gebackener Kabeljau | Dillsauce | Salzkartoffeln',
          komponenten: ['Gebackener Kabeljau', 'Dillsauce', 'Salzkartoffeln'],
        }),
      ]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Gebackener Kabeljau')).toBeTruthy());
    expect(screen.getByText('Dillsauce, Salzkartoffeln')).toBeTruthy();
    expect(screen.queryByText('Gebackener Kabeljau | Dillsauce | Salzkartoffeln')).toBeNull();
  });

  it('zeigt bei genau einer Komponente allein diese als Namen', async () => {
    mockPlaene = {
      Mensa: qr([gericht({ bezeichnung: 'Linsensuppe', komponenten: ['Linsensuppe'] })]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Linsensuppe')).toBeTruthy());
  });
});

describe('Gerichtsangaben — Kategorie, Bezeichnung, Preise, Zusatzstoffe', () => {
  it('zeigt Kategorie, Bezeichnung, alle drei Preise sowie Allergen- und Zusatzstoffhinweise', async () => {
    mockGroup = 'guest';
    mockPlaene = {
      Mensa: qr([
        gericht({ zusatzstoffe: ['Weizen', 'Farbstoff'], allergene: ['Weizen'] }),
      ]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText('6,50 €')).toBeTruthy();
    expect(screen.getByText(/Allergene: Weizen/)).toBeTruthy();
    expect(screen.getByText(/Zusatzstoffe: Farbstoff/)).toBeTruthy();
  });

  it('macht Allergene und Zusatzstoffe als solche unterscheidbar, statt sie doppelt zu nennen', async () => {
    mockPlaene = {
      Mensa: qr([gericht({ zusatzstoffe: ['Weizen', 'Farbstoff'], allergene: ['Weizen'] })]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText(/Allergene: Weizen/)).toBeTruthy());
    // Weizen steht als Allergen, nicht zusätzlich in der Zusatzstoff-Zeile.
    expect(screen.queryByText(/Zusatzstoffe: Weizen/)).toBeNull();
    expect(screen.getByText(/Zusatzstoffe: Farbstoff/)).toBeTruthy();
  });
});

describe('Anzeige von Gericht-Kennzeichnungen', () => {
  it('zeigt jede von der Quelle gelieferte Kennzeichnung am Gericht, einschließlich „artgerecht"', async () => {
    mockPlaene = {
      Mensa: qr([gericht({ kennzeichnungen: ['vegan', 'artgerecht'] })]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('vegan · artgerecht')).toBeTruthy());
  });
});

describe('Anzeige der CO₂-Klasse am Gericht', () => {
  it('zeigt die CO₂-Klasse eines Gerichts an', async () => {
    mockPlaene = { Mensa: qr([gericht({ co2Klasse: 'B' })]) };
    renderScreen();
    await waitFor(() => expect(screen.getByText('CO₂-Klasse B')).toBeTruthy());
    expect(screen.queryByText('Klimateller')).toBeNull();
  });

  it('kennzeichnet ein Gericht der besten CO₂-Klasse zusätzlich als Klimateller', async () => {
    mockPlaene = { Mensa: qr([gericht({ co2Klasse: 'A' })]) };
    renderScreen();
    await waitFor(() => expect(screen.getByText('CO₂-Klasse A')).toBeTruthy());
    expect(screen.getByText('Klimateller')).toBeTruthy();
  });

  it('nennt den Klimateller nur einmal, wenn die Quelle ihn auch als Kennzeichnung führt', async () => {
    mockPlaene = { Mensa: qr([gericht({ co2Klasse: 'A', kennzeichnungen: ['Vegan', 'Klimateller'] })]) };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Vegan')).toBeTruthy());
    expect(screen.getAllByText(/Klimateller/)).toHaveLength(1);
  });
});

describe('MENSA-F-012 / MENSA-F-014 zusammengefasste Liste über die gewählten Mensen', () => {
  it('führt ein an beiden Mensen angebotenes Gericht einmal und nennt beide Mensen', async () => {
    mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn(), move: jest.fn() };
    mockPlaene = { Mensa: qr([gericht()]), Sued: qr([gericht()]) };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getAllByText('Bolognese')).toHaveLength(1);
    expect(screen.getByText('Angeboten in: Hauptmensa, Mensa Süd')).toBeTruthy();
  });
});

describe('MENSA-F-013 Gliederung primär nach Mensa-Auswahlreihenfolge', () => {
  it('zeigt je gewählter Mensa einen Abschnitt mit Überschrift in Auswahlreihenfolge', async () => {
    mockSelection = { ids: ['Sued', 'Mensa'], loaded: true, toggle: jest.fn(), move: jest.fn() };
    mockPlaene = {
      Sued: qr([gericht({ schluessel: 'curry', bezeichnung: 'Curry' })]),
      Mensa: qr([gericht()]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Curry')).toBeTruthy());

    // Abschnittsüberschrift zusätzlich zum Chip → je Mensa zweimal im Baum.
    expect(screen.getAllByText('Mensa Süd').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Hauptmensa').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Curry')).toBeTruthy();
    expect(screen.getByText('Bolognese')).toBeTruthy();
  });
});

describe('MENSA-F-018 / MENSA-F-025 Abschnitt je Mensa, Angaben der Abschnitts-Mensa', () => {
  it('zeigt je Abschnitt den Preis der eigenen Mensa; der Mensa-Wechsel verschiebt kein Gericht', async () => {
    mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn(), move: jest.fn() };
    mockPlaene = {
      Mensa: qr([gericht({ preisStudierende: 3.3 })]),
      Sued: qr([gericht({ schluessel: 'curry', bezeichnung: 'Curry', preisStudierende: 9.9 })]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    // Bolognese im Hauptmensa-Abschnitt (3,30), Curry im Süd-Abschnitt (9,90) — beide gleichzeitig.
    expect(screen.getByText('3,30 €')).toBeTruthy();
    expect(screen.getByText('9,90 €')).toBeTruthy();

    // Aktive Mensa wechseln ändert die Preise/Positionen nicht.
    fireEvent.press(screen.getByLabelText('Mensa Süd'));
    await waitFor(() => expect(screen.getByText('9,90 €')).toBeTruthy());
    expect(screen.getByText('3,30 €')).toBeTruthy();
  });
});

describe('Einheitliche Blätter-Symbole', () => {
  it('zeigt an den Tages-Pfeilen das gemeinsame Symbolpaar', () => {
    renderScreen();
    expect(within(screen.getByLabelText('Vorheriger Tag')).getByText('chevron-back-sharp')).toBeTruthy();
    expect(within(screen.getByLabelText('Nächster Tag')).getByText('chevron-forward-sharp')).toBeTruthy();
  });
});

describe('MENSA-F-045 Blättern zu benachbarten Tagen', () => {
  it('ein Tastendruck auf „Nächster Tag" ändert das angezeigte Datum', async () => {
    renderScreen();
    const vorher = screen.getByText(/\d{2}\.\d{2}\.\d{4}/).props.children;
    fireEvent.press(screen.getByLabelText('Nächster Tag'));
    await waitFor(() =>
      expect(screen.getByText(/\d{2}\.\d{2}\.\d{4}/).props.children).not.toEqual(vorher),
    );
  });

  it('MENSA-F-043 „Zu heute" stellt die Tagesauswahl auf den aktuellen Tag zurück', async () => {
    renderScreen();
    const heute = screen.getByText(/\d{2}\.\d{2}\.\d{4}/).props.children;
    expect(screen.queryByText('Zurücksetzen')).toBeNull();

    fireEvent.press(screen.getByLabelText('Nächster Tag'));
    await waitFor(() =>
      expect(screen.getByText(/\d{2}\.\d{2}\.\d{4}/).props.children).not.toEqual(heute),
    );

    fireEvent.press(screen.getByText('Zurücksetzen'));
    await waitFor(() =>
      expect(screen.getByText(/\d{2}\.\d{2}\.\d{4}/).props.children).toEqual(heute),
    );
    expect(screen.queryByText('Zurücksetzen')).toBeNull();
  });

  it('„Tag zurück" ist am heutigen Tag nicht auslösbar (MENSA-F-042)', async () => {
    renderScreen();
    const zurueck = await screen.findByLabelText('Vorheriger Tag');
    expect(zurueck.props.accessibilityState.disabled).toBe(true);
  });
});

const OHNE_GRUPPIERUNG = {
  id: 'preis',
  eigen: false,
  gruppierung: 'keine',
  gerichteSortierung: { kriterium: 'preis', richtung: 'auf' },
};

/** Zwei Mensen; die Hauptmensa führt ein Gericht, Mensa Süd keines. */
function zweiMensenSuedOhneGericht() {
  mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn(), move: jest.fn() };
  mockPlaene = { Mensa: qr([gericht()]), Sued: qr([]) };
}

describe('Geschlossen-Hinweis für geschlossene Mensa', () => {
  it('zeigt den Geschlossen-Hinweis bei Mensa-Gruppierung in ihrem Abschnitt unter der Mensa-Überschrift', async () => {
    zweiMensenSuedOhneGericht();
    mockOeffnung.Sued = immerGeschlossen();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    // Chip und Abschnittsüberschrift tragen beide den Namen.
    expect(screen.getAllByText('Mensa Süd').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Mensa Süd hat an diesem Tag geschlossen\./)).toBeTruthy();
  });

  it('zeigt sie ohne Mensa-Gruppierung am Ende der Gerichtsliste', async () => {
    mockPreset = OHNE_GRUPPIERUNG;
    zweiMensenSuedOhneGericht();
    mockOeffnung.Sued = immerGeschlossen();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText('Mensa Süd hat an diesem Tag geschlossen.')).toBeTruthy();
  });

  it('zeigt für eine geöffnete Mensa ohne Gericht keinen Geschlossen-Hinweis', async () => {
    // Maßgeblich ist die Öffnungsangabe, nicht das Fehlen von Gerichten: Mensa Süd
    // ist laut Wochenplan geöffnet und führt dennoch keinen Speiseplan.
    zweiMensenSuedOhneGericht();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.queryByText(/hat an diesem Tag geschlossen/)).toBeNull();
  });
});

describe('Hinweis für geöffnete Mensa ohne Speiseplan', () => {
  it('zeigt bei Mensa-Gruppierung in ihrem Abschnitt den Hinweis samt Öffnungszeit, nicht den Geschlossen-Hinweis', async () => {
    zweiMensenSuedOhneGericht();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText('Für diesen Tag liegt kein Speiseplan vor.')).toBeTruthy();
    expect(screen.getByText('Geöffnet 12:00 - 14:00')).toBeTruthy(); // Süd-Öffnungszeit
    expect(screen.queryByText(/hat an diesem Tag geschlossen/)).toBeNull();
  });

  it('zeigt sie ohne Mensa-Gruppierung am Ende der Gerichtsliste, samt Öffnungszeit', async () => {
    mockPreset = OHNE_GRUPPIERUNG;
    zweiMensenSuedOhneGericht();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(
      screen.getByText('Mensa Süd: für diesen Tag liegt kein Speiseplan vor.'),
    ).toBeTruthy();
    expect(screen.getByText('Mensa Süd: geöffnet 12:00 - 14:00')).toBeTruthy();
  });
});

describe('Grund und Zeitraum einer Schließung', () => {
  it('nennt Grund und Enddatum zusammen mit dem Geschlossen-Hinweis', async () => {
    // Mensa Süd, Stand 2026-09-22: Betriebsferien bis zum 04.10.
    zweiMensenSuedOhneGericht();
    mockOeffnung.Sued = immerGeschlossen(
      { grund: 'Restaurant-Schließtag: Betriebsferien' },
      [
        {
          bezeichnung: 'Betriebsferien',
          von: '2026-09-01',
          bis: '2026-10-04',
          feiertag: false,
          geltungsbereich: 'mensa',
        },
      ],
    );
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(
      screen.getByText(/Restaurant-Schließtag: Betriebsferien, bis 04\.10\./),
    ).toBeTruthy();
  });

  it('zeigt ohne Grundangabe allein den Geschlossen-Hinweis', async () => {
    zweiMensenSuedOhneGericht();
    mockOeffnung.Sued = immerGeschlossen();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText('Mensa Süd hat an diesem Tag geschlossen.')).toBeTruthy();
    expect(screen.queryByText(/bis \d{2}\.\d{2}\./)).toBeNull();
  });
});

describe('Ausweis der Ausgabezeit bei abweichender Öffnungszeit', () => {
  it('weist Öffnungszeit und Ausgabezeit getrennt aus, wo die Quelle eine abweichende Ausgabezeit führt', async () => {
    // Max-Ophüls-Platz: offen ab 08:00, Essensausgabe ab 11:30.
    mockOeffnung.Mensa = wochenplanMit('08:00 - 14:15', { ausgabeBeginn: '11:30' });
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText('Geöffnet 08:00 - 14:15')).toBeTruthy();
    expect(screen.getByText('Ausgabe 11:30 - 14:15')).toBeTruthy();
  });

  it('weist ohne Abweichung allein die Öffnungszeit aus', async () => {
    // Hauptmensa: die Quelle setzt die Ausgabezeit nur bei Abweichung.
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText('Geöffnet 11:30 - 14:45')).toBeTruthy();
    expect(screen.queryByText(/^Ausgabe /)).toBeNull();
  });

  it('nennt die Ausgabezeit auch in der Öffnungszeit-Zeile am Listenende', async () => {
    mockPreset = OHNE_GRUPPIERUNG;
    mockOeffnung.Mensa = wochenplanMit('08:00 - 14:15', { ausgabeBeginn: '11:30' });
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(
      screen.getByText('Hauptmensa: geöffnet 08:00 - 14:15, Ausgabe 11:30 - 14:15'),
    ).toBeTruthy();
  });
});

describe('Wiedereröffnungshinweis an der geschlossenen Mensa', () => {
  // Der Wiedereröffnungstag kommt aus Öffnungsvorschau und Schließtagen der
  // Schnittstelle; das Backend ermittelt ihn daraus und liefert ihn mit dem
  // Tages-Speiseplan (MensaQuelle.NaechsteOeffnung). Der Speiseplan-Bestand, aus
  // dem er früher stammte, ist mit der Ablösung von INT-015 entfallen.
  it('zeigt den nächstgelegenen Öffnungstag des Vorausblicks (Geschlossene Mensa mit späterem Öffnungstag)', async () => {
    zweiMensenSuedOhneGericht();
    // MONTAG = 2026-09-07; 2026-09-09 ist Mittwoch, zwei Tage entfernt.
    mockPlaene.Sued = qr([], {}, '2026-09-09');
    mockOeffnung.Sued = immerGeschlossen();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText(/Wieder geöffnet am Mittwoch\.$/)).toBeTruthy();
  });

  it('zeigt keinen Wiedereröffnungshinweis, wo der Vorausblick keinen Öffnungstag hergibt', async () => {
    zweiMensenSuedOhneGericht();
    mockPlaene.Sued = qr([], {}, null);
    mockOeffnung.Sued = immerGeschlossen();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText(/Mensa Süd hat an diesem Tag geschlossen\.$/)).toBeTruthy();
    expect(screen.queryByText(/Wieder geöffnet/)).toBeNull();
  });

  it('ergänzt das Datum in Kurzform, wenn der Tag mehr als sechs Tage entfernt liegt', async () => {
    zweiMensenSuedOhneGericht();
    // MONTAG = 2026-09-07; 2026-09-20 (Sonntag) liegt 13 Tage entfernt.
    mockPlaene.Sued = qr([], {}, '2026-09-20');
    mockOeffnung.Sued = immerGeschlossen();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText(/Wieder geöffnet am Sonntag, 20\.09\.$/)).toBeTruthy();
  });

  it('nennt ihn auch für eine Mensa, für die grundsätzlich kein Speiseplan geführt wird', async () => {
    // Drei Standorte führen nie einen Speiseplan; die Öffnungsangaben der
    // Schnittstelle tragen die Aussage trotzdem.
    zweiMensenSuedOhneGericht();
    mockPlaene.Sued = qr([], {}, '2026-09-09');
    mockOeffnung.Sued = immerGeschlossen({ grund: 'Restaurant-Schließtag: Betriebsferien' });
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(
      screen.getByText(
        /Mensa Süd hat an diesem Tag geschlossen\. Restaurant-Schließtag: Betriebsferien\. Wieder geöffnet am Mittwoch\.$/,
      ),
    ).toBeTruthy();
  });
});

describe('Keine Öffnungszeit für geschlossene Mensa', () => {
  it('zeigt bei Mensa-Gruppierung an ihrer Abschnittsüberschrift keine Öffnungszeit', async () => {
    zweiMensenSuedOhneGericht();
    mockOeffnung.Sued = immerGeschlossen();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.queryByText(/Geöffnet 12:00/)).toBeNull(); // Süd-Öffnungszeit
    expect(screen.getByText(/Geöffnet 11:30/)).toBeTruthy(); // Hauptmensa mit Angebot weiterhin
  });

  it('zeigt ohne Mensa-Gruppierung keine Öffnungszeit-Zeile am Listenende', async () => {
    mockPreset = OHNE_GRUPPIERUNG;
    zweiMensenSuedOhneGericht();
    mockOeffnung.Sued = immerGeschlossen();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.queryByText(/Mensa Süd: geöffnet/)).toBeNull();
    expect(screen.getByText(/Hauptmensa: geöffnet/)).toBeTruthy();
  });

  it('zeigt die Öffnungszeit einer geöffneten Mensa ohne Speiseplan dagegen an', async () => {
    zweiMensenSuedOhneGericht();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText('Geöffnet 12:00 - 14:00')).toBeTruthy();
  });
});

describe('Nicht auswählbare Chips ohne sichtbaren Abschnitt', () => {
  it('stellt bei Gruppierung „nach Kategorie" den Chip einer vollständig weggefilterten Kategorie als nicht auswählbar dar', async () => {
    mockPreset = {
      id: 'eigen-kat',
      eigen: true,
      gruppierung: 'kategorie',
      gruppenreihenfolge: { kriterium: 'reihenfolge', richtung: 'auf' },
      gerichteSortierung: { kriterium: 'quelle', richtung: 'auf' },
    };
    mockSelection = { ids: ['Mensa'], loaded: true, toggle: jest.fn(), move: jest.fn() };
    mockPlaene = {
      Mensa: qr([
        gericht({ schluessel: 'a', bezeichnung: 'Auflauf', kategorie: 'Wok', preisStudierende: 3.3 }),
        gericht({ schluessel: 'teuer', bezeichnung: 'Steak', kategorie: 'Aktion', preisStudierende: 9.9 }),
      ]),
    };
    mockLimit = 5;
    renderScreen();
    await waitFor(() => expect(screen.getByText('Auflauf')).toBeTruthy());
    const aktion = screen.getByLabelText('Aktion (an diesem Tag geschlossen)');
    expect(aktion.props.accessibilityState.disabled).toBe(true);
  });

  it('lässt bei Mensa-Gruppierung den Chip einer geschlossenen Mensa auswählbar, er führt zu ihrem Abschnitt mit dem Geschlossen-Hinweis', async () => {
    zweiMensenSuedOhneGericht();
    mockOeffnung.Sued = immerGeschlossen();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    const chip = screen.getByLabelText('Mensa Süd');
    expect(chip.props.accessibilityState.disabled).toBe(false);
    fireEvent.press(chip);
    expect(screen.getByText(/Mensa Süd hat an diesem Tag geschlossen\./)).toBeTruthy();
  });

  it('lässt den Chip einer geöffneten Mensa ohne Speiseplan auswählbar, er führt zu ihrem Abschnitt mit dem Hinweis auf den fehlenden Speiseplan', async () => {
    zweiMensenSuedOhneGericht();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    const chip = screen.getByLabelText('Mensa Süd');
    expect(chip.props.accessibilityState.disabled).toBe(false);
    fireEvent.press(chip);
    expect(screen.getByText('Für diesen Tag liegt kein Speiseplan vor.')).toBeTruthy();
  });
});

describe('Hinweis bei vollständig gefilterter Mensa', () => {
  it('führt den Abschnitt einer Mensa fort, deren Gerichte alle durch die Filtervorgaben ausgeblendet sind, mit einem eigenen, vom Geschlossen-Hinweis unterscheidbaren Hinweis', async () => {
    mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn(), move: jest.fn() };
    mockPlaene = {
      Mensa: qr([gericht({ preisStudierende: 9.9 })]),
      Sued: qr([gericht({ schluessel: 'curry', bezeichnung: 'Curry', preisStudierende: 2.2 })]),
    };
    mockLimit = 5;
    renderScreen();
    await waitFor(() => expect(screen.getByText('Curry')).toBeTruthy());
    // Chip und Abschnittsüberschrift — der Abschnitt bleibt bestehen.
    expect(screen.getAllByText('Hauptmensa').length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText('Alle Gerichte dieser Mensa sind durch deine Filter ausgeblendet.'),
    ).toBeTruthy();
    expect(screen.queryByText(/hat an diesem Tag geschlossen/)).toBeNull();
  });
});

describe('Öffnungszeit an der Mensa-Abschnittsüberschrift', () => {
  it('zeigt bei Mensa-Gruppierung die Öffnungszeit an der Abschnittsüberschrift, nicht am Listenende', async () => {
    mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn(), move: jest.fn() };
    mockPlaene = {
      Mensa: qr([gericht()]),
      Sued: qr([gericht({ schluessel: 'curry', bezeichnung: 'Curry' })]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText('Geöffnet 11:30 - 14:45')).toBeTruthy();
    expect(screen.queryByText(/Hauptmensa: geöffnet/)).toBeNull();
  });

  it('zeigt die Abschnittsüberschrift mit Öffnungszeit auch bei nur einer gewählten Mensa', async () => {
    renderScreen(); // Standard-Auswahl: nur „Mensa".
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText('Hauptmensa')).toBeTruthy();
    expect(screen.getByText('Geöffnet 11:30 - 14:45')).toBeTruthy();
  });

  it('zeigt ohne Mensa-Gruppierung die Öffnungszeiten am Ende der Gerichtsliste', async () => {
    mockPreset = OHNE_GRUPPIERUNG;
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText(/Hauptmensa: geöffnet/)).toBeTruthy();
    expect(screen.queryByText('Geöffnet 11:30 - 14:45')).toBeNull();
  });

  it('führt die Öffnungszeit an der Überschrift auch für eine geöffnete Mensa ohne Speiseplan', async () => {
    zweiMensenSuedOhneGericht();
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    // Überschrift der Süd-Mensa mit Öffnungszeit und dem Hinweis darunter.
    expect(screen.getAllByText('Mensa Süd').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Geöffnet 12:00 - 14:00')).toBeTruthy();
    expect(screen.getByText('Für diesen Tag liegt kein Speiseplan vor.')).toBeTruthy();
    expect(screen.queryByText(/Mensa Süd: geöffnet/)).toBeNull();
  });
});

describe('Ausweis der anbietenden Mensa ohne Mensa-Gliederung', () => {
  it('nennt bei „keine Gruppierung" die Mensa eines Gerichts, das nur an einer von mehreren gewählten Mensen angeboten wird', async () => {
    mockPreset = {
      id: 'preis',
      eigen: false,
      gruppierung: 'keine',
      gerichteSortierung: { kriterium: 'preis', richtung: 'auf' },
    };
    mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn(), move: jest.fn() };
    mockPlaene = { Mensa: qr([gericht()]), Sued: qr([]) };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText('Angeboten in: Hauptmensa')).toBeTruthy();
  });

  it('nennt bei Gruppierung „nach Kategorie" an jedem Gericht die anbietende(n) Mensa/Mensen', async () => {
    mockPreset = {
      id: 'eigen-kat',
      eigen: true,
      gruppierung: 'kategorie',
      gruppenreihenfolge: { kriterium: 'reihenfolge', richtung: 'auf' },
      gerichteSortierung: { kriterium: 'quelle', richtung: 'auf' },
    };
    mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn(), move: jest.fn() };
    mockPlaene = {
      Mensa: qr([gericht({ schluessel: 'a', bezeichnung: 'Auflauf', kategorie: 'Wok' })]),
      Sued: qr([gericht({ schluessel: 'b', bezeichnung: 'Brot', kategorie: 'Aktion' })]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Auflauf')).toBeTruthy());
    expect(screen.getByText('Angeboten in: Hauptmensa')).toBeTruthy();
    expect(screen.getByText('Angeboten in: Mensa Süd')).toBeTruthy();
  });

  it('nennt keine Mensa, wenn insgesamt nur eine Mensa gewählt ist', async () => {
    mockPreset = {
      id: 'preis',
      eigen: false,
      gruppierung: 'keine',
      gerichteSortierung: { kriterium: 'preis', richtung: 'auf' },
    };
    renderScreen(); // Standard-Auswahl: nur „Mensa".
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.queryByText(/Angeboten in/)).toBeNull();
  });
});

describe('MENSA-F-120 Handlung „Alle Mensen anzeigen" am Seitenende', () => {
  it('stellt die Handlung bereit und öffnet die Alle-Mensen-Ansicht', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    fireEvent.press(screen.getByText('Alle Mensen anzeigen'));
    expect(mockRouter.push).toHaveBeenCalledWith(expect.stringContaining('/canteen/alle'));
  });
});

describe('MENSA-F-280 Zugang zum Ernährungsfilter auf Titelhöhe', () => {
  it('rendert den Filterzugang nicht mehr in der Datumszeile des Bildschirms', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    // Der Zugang sitzt jetzt in der Kopfzeile (headerRight, siehe FilterZugang.test.tsx).
    expect(screen.queryByLabelText('Ernährungsfilter öffnen')).toBeNull();
  });
});

describe('MENSA-F-190 / MENSA-F-200 Unverträglichkeiten-Filter blendet Gerichte aus und zählt sie', () => {
  it('blendet ein betroffenes Gericht aus und nennt die Anzahl am Seitenende', async () => {
    mockPlaene = {
      Mensa: qr([
        gericht(),
        gericht({ schluessel: 'fisch', bezeichnung: 'Fischfilet', zusatzstoffe: ['Fisch'] }),
      ]),
    };
    mockVerzeichnisse = {
      data: { kategorien: [], zusatzstoffe: [{ id: 'D', bezeichnung: 'Fisch' }], kennzeichnungen: [] },
    };
    mockCodes = ['D'];
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.queryByText('Fischfilet')).toBeNull();
    expect(screen.getByText('1 Gericht wegen deiner Filter ausgeblendet')).toBeTruthy();
  });

  it('MENSA-F-235 blendet Gerichte über dem Höchstpreis aus und zählt sie', async () => {
    mockPlaene = {
      Mensa: qr([
        gericht({ preisStudierende: 3.3 }),
        gericht({ schluessel: 'teuer', bezeichnung: 'Steak', preisStudierende: 9.9 }),
      ]),
    };
    mockLimit = 4;
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.queryByText('Steak')).toBeNull();
    expect(screen.getByText('1 Gericht wegen deiner Filter ausgeblendet')).toBeTruthy();
  });

  it('ohne festgelegte Unverträglichkeit verhält sich die Liste unverändert', async () => {
    mockPlaene = {
      Mensa: qr([
        gericht(),
        gericht({ schluessel: 'fisch', bezeichnung: 'Fischfilet', zusatzstoffe: ['Fisch'] }),
      ]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Fischfilet')).toBeTruthy());
    expect(screen.queryByText(/ausgeblendet/)).toBeNull();
  });
});

describe('MENSA-F-240 Herunterziehen lädt die Tagespläne neu', () => {
  it('löst beim Herunterziehen einen erneuten Abruf aus', async () => {
    const refetch = jest.fn(() => Promise.resolve());
    mockPlaene = { Mensa: qr([gericht()], { refetch }) };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    const control = screen.UNSAFE_getByType(RefreshControl);
    mockBewertungenNeuLaden.mockClear();
    fireEvent(control, 'refresh');
    expect(refetch).toHaveBeenCalled();
    expect(mockBewertungenNeuLaden).toHaveBeenCalledTimes(1);
  });
});

describe('MENSA-F-060 sichtbare Fehlermeldung statt stiller Leeransicht', () => {
  it('zeigt bei einem Ladefehler ohne Zwischenspeicher eine Fehlermeldung mit Wiederholen', async () => {
    mockPlaene = {
      Mensa: qr(undefined, {
        isError: true,
        error: new AppError({ kind: 'server', message: 'error.server', status: 500, retryable: true }),
      }),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Etwas ist schiefgelaufen')).toBeTruthy());
    expect(screen.getByText('Erneut versuchen')).toBeTruthy();
  });
});

describe('Chip-Leiste zeigt Gruppen der aktiven Gruppierung', () => {
  it('blendet ohne Gruppierung (Preset „Preis") die Chip-Leiste und die Abschnittsüberschriften aus und sortiert nach Preis', async () => {
    mockPreset = {
      id: 'preis',
      eigen: false,
      gruppierung: 'keine',
      gerichteSortierung: { kriterium: 'preis', richtung: 'auf' },
    };
    mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn(), move: jest.fn() };
    mockPlaene = {
      Mensa: qr([gericht({ schluessel: 'teuer', bezeichnung: 'Steak', preisStudierende: 9.9 })]),
      Sued: qr([gericht({ schluessel: 'billig', bezeichnung: 'Suppe', preisStudierende: 2.2 })]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Suppe')).toBeTruthy());

    // Keine Mensa-Abschnittsüberschriften mehr (nur der Chip wäre doppelt).
    expect(screen.queryByText('Hauptmensa')).toBeNull();
    expect(screen.queryByText('Mensa Süd')).toBeNull();

    // Reihenfolge im Baum: günstigeres Gericht zuerst (aufsteigend nach Preis).
    const namen = screen.getAllByText(/^(Suppe|Steak)$/).map((n) => n.props.children);
    expect(namen).toEqual(['Suppe', 'Steak']);
    expect(screen.getByText('2,20 €')).toBeTruthy();
  });

  it('zeigt bei Gruppierung „nach Kategorie" Kategorie-Chips statt Mensa-Chips', async () => {
    mockPreset = {
      id: 'eigen-kat',
      eigen: true,
      gruppierung: 'kategorie',
      gruppenreihenfolge: { kriterium: 'reihenfolge', richtung: 'auf' },
      gerichteSortierung: { kriterium: 'quelle', richtung: 'auf' },
    };
    mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn(), move: jest.fn() };
    mockPlaene = {
      Mensa: qr([gericht({ schluessel: 'a', bezeichnung: 'Auflauf', kategorie: 'Wok' })]),
      Sued: qr([gericht({ schluessel: 'b', bezeichnung: 'Brot', kategorie: 'Aktion' })]),
    };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Auflauf')).toBeTruthy());
    // Kategorie-Namen erscheinen als Chip und als Abschnittsüberschrift.
    expect(screen.getAllByText('Wok').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Aktion').length).toBeGreaterThanOrEqual(2);
    // Mensa-Namen tauchen nicht mehr als Chips/Überschriften auf.
    expect(screen.queryByText('Hauptmensa')).toBeNull();
  });
});

describe('Anzeige von Gesamtbewertung und Bewertungsanzahl in der Übersicht', () => {
  const uebersicht = (durchschnitt: number, anzahl: number) => ({
    gerichtSchluessel: 'bolognese',
    gesamt: { durchschnitt, anzahl },
    heute: null,
  });

  it('zeigt die gerundete Stufe als Symbol mit Anzahl und Vorlesetext', async () => {
    mockUebersichten = new Map([['bolognese', uebersicht(2.4, 12)]]);
    renderScreen();
    const anzeige = await screen.findByLabelText('Bewertung: gut, 12 Bewertungen');
    expect(within(anzeige).getByText('12')).toBeTruthy();
    expect(within(anzeige).getAllByTestId('symbol-daumenHoch', VERSTECKT)).toHaveLength(1);
  });

  it.each([[1.4, 'daumenRunter', 1], [2.5, 'daumenHoch', 2]])('rundet %s auf %s', async (durchschnitt, symbol, zahl) => {
    mockUebersichten = new Map([['bolognese', uebersicht(durchschnitt, 1)]]);
    renderScreen();
    await screen.findByText('Bolognese');
    expect(screen.getAllByTestId(`symbol-${symbol}`, VERSTECKT)).toHaveLength(zahl);
  });

  it('zeigt bei einem unbewerteten Gericht nichts', async () => {
    renderScreen();
    await screen.findByText('Bolognese');
    expect(screen.queryByLabelText(/^Bewertung:/)).toBeNull();
  });
});

describe('Eingabe der eigenen Bewertung ausschließlich in der Detailansicht', () => {
  it('bietet in der Liste keine Eingabe, auch nicht bei bewerteten Gerichten', async () => {
    mockStufen = { bolognese: 3 };
    renderScreen();
    await screen.findByText('Bolognese');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByText(/[☆★]/)).toBeNull();
  });

  it('öffnet beim Antippen der Karte die Detailansicht des Gerichts', async () => {
    renderScreen();
    fireEvent.press(await screen.findByText('Bolognese'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/canteen/gericht',
      params: { schluessel: 'bolognese', mensa: 'Mensa', datum: '2026-09-07' },
    });
  });
});

describe('Lieblingsgericht aus Höchstbewertung', () => {
  it('kennzeichnet das Gericht mit eigener Höchstbewertung auch mit Text', async () => {
    mockStufen = { bolognese: 3 };
    renderScreen();
    expect(await screen.findByText('Lieblingsgericht')).toBeTruthy();
    expect(screen.getByTestId('symbol-lieblingsgericht', VERSTECKT)).toBeTruthy();
  });

  it('kennzeichnet eine niedrigere eigene Stufe nicht', async () => {
    mockStufen = { bolognese: 2 };
    renderScreen();
    await screen.findByText('Bolognese');
    expect(screen.queryByText('Lieblingsgericht')).toBeNull();
  });
});

describe('Sortierkriterien für Gerichte', () => {
  const namen = () => screen.getAllByText(/^(Apfel|Birne|Clou)$/).map((n) => n.props.children);
  const sortiere = (kriterium: string) => {
    mockPreset = { ...mockPreset, gerichteSortierung: { kriterium, richtung: 'ab' } };
    mockPlaene = {
      Mensa: qr(['Apfel', 'Birne', 'Clou'].map((n) => gericht({ schluessel: n, bezeichnung: n }))),
    };
    mockStufen = { Birne: 3, Clou: 1 };
    mockUebersichten = new Map([
      ['Apfel', { gesamt: { durchschnitt: 1.2, anzahl: 4 } }],
      ['Clou', { gesamt: { durchschnitt: 2.8, anzahl: 4 } }],
    ]);
    renderScreen();
  };

  it('sortiert nach der eigenen Stufe, unbewertete ans Ende', async () => {
    sortiere('eigeneBewertung');
    await screen.findByText('Apfel');
    expect(namen()).toEqual(['Birne', 'Clou', 'Apfel']);
  });

  it('sortiert nach dem Community-Durchschnitt, unbewertete ans Ende', async () => {
    sortiere('community');
    await screen.findByText('Apfel');
    expect(namen()).toEqual(['Clou', 'Apfel', 'Birne']);
  });
});

describe('Altershinweis bei veralteten Daten der Mensa-Schnittstelle', () => {
  const TAG = 24 * 60 * 60_000;

  const mitQuelleStand = (alterMs: number | null) =>
    qr([gericht()], {
      data: {
        gerichte: [gericht()],
        standAlter: {
          abgerufenAm: new Date().toISOString(),
          quelleStand: alterMs === null ? null : new Date(Date.now() - alterMs).toISOString(),
        },
        naechsteOeffnung: null,
      },
    });

  it('zeigt den Hinweis bei bestehender Netzverbindung, wenn die Quelle einen überalterten Stand meldet', async () => {
    // Messung vom 2026-09-22: 6,7 Tage alte Speisepläne, während `/health` der
    // Quelle weiterhin `ok` meldete. Ohne diesen Hinweis wäre das für die
    // Nutzerin nicht von einem aktuellen Plan zu unterscheiden.
    mockPlaene = { Mensa: mitQuelleStand(7 * TAG) };
    renderScreen();
    await waitFor(() =>
      expect(screen.getByText(/Die Mensa-Schnittstelle meldet einen veralteten Stand/)).toBeTruthy(),
    );
    // Die Gerichte werden trotzdem angezeigt, nicht durch den Hinweis ersetzt.
    expect(screen.getByText('Bolognese')).toBeTruthy();
  });

  it('zeigt keinen Hinweis, solange die Quelle einen Stand innerhalb der Gültigkeitsdauer meldet', async () => {
    mockPlaene = { Mensa: mitQuelleStand(60_000) };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.queryByText(/veralteten Stand/)).toBeNull();
  });

  it('zeigt keinen Hinweis, wenn die Quelle gar keinen Stand meldet', async () => {
    mockPlaene = { Mensa: mitQuelleStand(null) };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.queryByText(/veralteten Stand/)).toBeNull();
  });

  it('richtet sich nach der ältesten gemeldeten Angabe über die gewählten Mensen', async () => {
    mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn() };
    mockPlaene = { Mensa: mitQuelleStand(60_000), Sued: mitQuelleStand(7 * TAG) };
    renderScreen();
    await waitFor(() =>
      expect(screen.getByText(/Die Mensa-Schnittstelle meldet einen veralteten Stand/)).toBeTruthy(),
    );
  });

  it('übergeht eine nicht lesbare Standangabe, statt sie für die älteste zu halten', async () => {
    // Die unlesbare Angabe steht hinten: ein ungeschützter Vergleich hätte sie
    // als „älteste" gewählt und damit den Hinweis für Mensa unterdrückt.
    mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn() };
    const kaputt = qr([gericht()], {
      data: {
        gerichte: [gericht()],
        standAlter: { abgerufenAm: new Date().toISOString(), quelleStand: 'kein Datum' },
        naechsteOeffnung: null,
      },
    });
    mockPlaene = { Mensa: mitQuelleStand(7 * TAG), Sued: kaputt };
    renderScreen();
    await waitFor(() =>
      expect(screen.getByText(/Die Mensa-Schnittstelle meldet einen veralteten Stand/)).toBeTruthy(),
    );
  });
});

describe('Tageswechsel durch Wischen', () => {
  it('blättert bei wiederholtem Wischen jeweils vom angezeigten Tag aus', async () => {
    const erzeugen = jest.spyOn(PanResponder, 'create');
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    // Die erste Konfiguration ist die, die `useRef` behält.
    const wischen = () =>
      act(() => {
        erzeugen.mock.calls[0]![0].onPanResponderRelease!({} as never, { dx: -100, dy: 0 } as never);
      });

    wischen();
    expect(screen.getByText('Dienstag, 08.09.2026')).toBeTruthy();
    wischen();
    expect(screen.getByText('Mittwoch, 09.09.2026')).toBeTruthy();
    erzeugen.mockRestore();
  });
});

describe('Aktueller Tag als Ausgangspunkt der Tagesauswahl', () => {
  let melden: (s: AppStateStatus) => void;
  let abo: jest.SpyInstance;
  beforeEach(() => {
    abo = jest.spyOn(AppState, 'addEventListener').mockImplementation((_typ, hoerer) => {
      melden = hoerer as (s: AppStateStatus) => void;
      return { remove: jest.fn() } as never;
    });
  });
  afterEach(() => {
    abo.mockImplementation(() => ({ remove: jest.fn() }) as never);
    jest.setSystemTime(MONTAG);
  });
  const naechsterMorgen = (tag: number) =>
    act(() => {
      jest.setSystemTime(new Date(2026, 8, tag, 8, 0, 0));
      melden('active');
    });

  it('geht beim Zurückkehren in den Vordergrund mit, wenn die Ansicht auf heute stand', () => {
    renderScreen();
    naechsterMorgen(8);
    expect(screen.getByText('Dienstag, 08.09.2026')).toBeTruthy();
    expect(screen.queryByLabelText('Datum auf heute zurücksetzen')).toBeNull();
  });

  it('lässt einen bewusst gewählten anderen Tag stehen', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Nächster Tag'));
    fireEvent.press(screen.getByLabelText('Nächster Tag'));
    naechsterMorgen(8);
    expect(screen.getByText('Mittwoch, 09.09.2026')).toBeTruthy();
    expect(screen.getByLabelText('Datum auf heute zurücksetzen')).toBeTruthy();
  });

  it('bemerkt den Datumswechsel auch bei durchgehend geöffneter App', () => {
    const takt = jest.spyOn(globalThis, 'setInterval');
    renderScreen();
    const minuetlich = takt.mock.calls.filter((c) => c[1] === 60_000).map((c) => c[0] as () => void);
    act(() => {
      jest.setSystemTime(new Date(2026, 8, 8, 0, 0, 30));
      minuetlich.forEach((f) => f());
    });
    expect(screen.getByText('Dienstag, 08.09.2026')).toBeTruthy();
    takt.mockRestore();
  });
});

describe('Sichtbare Fehlermeldung beim Ladefehler', () => {
  const ladefehler = () => qr(undefined, { isError: true, error: new Error('x') });
  beforeEach(() => {
    mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn(), move: jest.fn() };
    mockPlaene = { Mensa: qr([gericht()]), Sued: ladefehler() };
  });

  it.each(['mensa', 'kategorie'])('kennzeichnet eine ausgefallene Mensa, die übrigen bleiben (Gruppierung %s)', async (gruppierung) => {
    mockPreset = { ...mockPreset, gruppierung };
    renderScreen();
    await waitFor(() => expect(screen.getByText('Bolognese')).toBeTruthy());
    expect(screen.getByText(/Speiseplan konnte nicht geladen werden/)).toBeTruthy();
    expect(screen.queryByText(/kein Speiseplan vor/)).toBeNull();
    fireEvent.press(screen.getByText('Erneut versuchen'));
    expect(mockPlaene.Sued.refetch).toHaveBeenCalled();
  });

  it('meldet den Fehler statt „Heute kein Angebot", wenn sonst nichts angeboten wird', async () => {
    mockPlaene.Mensa = qr([]);
    renderScreen();
    await waitFor(() => expect(screen.getByText(/Speiseplan konnte nicht geladen werden/)).toBeTruthy());
    expect(screen.queryByText('Heute kein Angebot')).toBeNull();
  });
});

/** Alle gewählten Mensen sind zu; die Vorausschau nennt je Mensa den ersten Öffnungstag. */
function allesGeschlossen(hauptmensa: string | null, sued: string | null) {
  mockSelection = { ids: ['Mensa', 'Sued'], loaded: true, toggle: jest.fn(), move: jest.fn() };
  mockPlaene = { Mensa: qr([], {}, hauptmensa), Sued: qr([], {}, sued) };
  mockOeffnung = {
    Mensa: immerGeschlossen({ grund: 'Betriebsferien' }),
    Sued: immerGeschlossen(),
  };
}

describe('Schließtag aller gewählten Mensen', () => {
  it('Ferien: nennt die Schließung als Hauptaussage und bietet den Sprung zum frühesten Tag an', async () => {
    allesGeschlossen('2027-01-11', '2027-01-04');
    renderScreen();
    expect(await screen.findByText('Geschlossen bis 3. Januar')).toBeTruthy();
    expect(screen.getByText(/Hauptmensa hat an diesem Tag geschlossen\. Betriebsferien\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Zum 4. Januar' })).toBeTruthy();
    expect(screen.queryByText(/kein Angebot|kein Speiseplan/)).toBeNull();
  });

  it('Sprung ausgelöst: zeigt den Speiseplan des genannten Tages', async () => {
    allesGeschlossen('2027-01-04', '2027-01-04');
    renderScreen();
    const sprung = await screen.findByRole('button', { name: 'Zum 4. Januar' });
    mockPlaene = { Mensa: qr([gericht()]), Sued: qr([]) };
    mockOeffnung = { Mensa: wochenplanMit('11:30 - 14:45'), Sued: wochenplanMit('12:00 - 14:00') };
    fireEvent.press(sprung);
    expect(await screen.findByText('Montag, 04.01.2027')).toBeTruthy();
    expect(screen.getByText('Bolognese')).toBeTruthy();
  });

  it('Kein Wiedereröffnungstag bekannt: kein Sprung', async () => {
    allesGeschlossen(null, null);
    renderScreen();
    expect(await screen.findByText('Mensen geschlossen')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Zum / })).toBeNull();
    expect(screen.getByRole('button', { name: 'Alle Mensen anzeigen' })).toBeTruthy();
  });
});

describe('Leerzustand nennt den angezeigten Tag', () => {
  it('Leerzustand an einem anderen Tag spricht von „an diesem Tag"', async () => {
    mockPlaene = { Mensa: qr([]) };
    renderScreen();
    expect(await screen.findByText('Heute kein Angebot')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Nächster Tag'));
    expect(await screen.findByText('An diesem Tag kein Angebot')).toBeTruthy();
    expect(screen.queryByText('Heute kein Angebot')).toBeNull();
  });
});
