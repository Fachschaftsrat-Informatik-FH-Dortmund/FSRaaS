import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Modal, StyleSheet } from 'react-native';

import { writeJson } from '@/storage/kv';
import { AppError } from '@/errors/AppError';
import { ThemeProvider } from '@/theme';
import { SCHEDULE_NEUTRAL } from '@/theme/tokens';
import { anzeigeFarbe } from '../farbe';
import { __resetAnsichtEinstellungenForTest } from '../ansichtEinstellungen';
import { __resetPlanungAktionForTest } from '../planungAktion';
import { __resetPlanungsEinstellungenForTest } from '../planungseinstellungen';
import { PlanungSpeichernZugang } from '../ui/PlanungSpeichernZugang';
import { PlanungScreen } from './PlanungScreen';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));

const mockDispatch = jest.fn();
let letztePreventRemove: { verhindern: boolean; callback: (e: { data: { action: unknown } }) => void } | null = null;
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => ({ dispatch: mockDispatch }),
  usePreventRemove: (verhindern: boolean, callback: (e: { data: { action: unknown } }) => void) => {
    letztePreventRemove = { verhindern, callback };
  },
}));

// Change `planungsmodus-sichern-absturz`, design.md Entscheidung 1: der
// Mitschnitt hält fest, womit `PlanungScreen` die Kopfzeilen-Aktion anmeldet.
// Das echte Modulverhalten bleibt erhalten — `usePlanungAktion` und
// `__resetPlanungAktionForTest` arbeiten weiter auf demselben Zustand.
const mockRegistrierungen: (unknown | null)[] = [];
jest.mock('../planungAktion', () => {
  const echt = jest.requireActual('../planungAktion');
  return {
    ...echt,
    registriereePlanungAktion: (aktion: unknown | null) => {
      mockRegistrierungen.push(aktion);
      return echt.registriereePlanungAktion(aktion);
    },
  };
});

let mockBerechtigt = true;
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: mockBerechtigt ? 'signed-in' : 'signed-out', istFb4Angehoerig: mockBerechtigt }),
}));

let mockEinrichtung: { endpunkte: string[]; gruppenkennung: string | null };
let mockEntries: any[];
const mockMehrereUebernehmen = jest.fn();

jest.mock('../einrichtung', () => ({
  useEinrichtung: () => ({ einrichtung: mockEinrichtung, loaded: true }),
}));

jest.mock('../planStore', () => ({
  useScheduleEntries: () => ({ entries: mockEntries, loaded: true, mehrereUebernehmen: mockMehrereUebernehmen }),
}));

let mockStudiengaenge: { sname: string; name: string; grades: string[]; po: string | null }[];
let mockTermineQuery: any;

/** Zustand der Endpunktliste, wie `quellenZustand.studiengaengeZustand` ihn bei Erfolg liefert. */
function mockGeladen(data: unknown) {
  return {
    data,
    isPending: false,
    isError: false,
    isFetching: false,
    isStale: false,
    error: undefined,
    dataUpdatedAt: Date.now(),
    refetch: jest.fn(),
  };
}
let mockStudiengaengeZustand: any;

jest.mock('../api', () => ({
  useStudiengaenge: () => ({
    studiengaenge: mockStudiengaenge,
    zustand: mockStudiengaengeZustand ?? mockGeladen(mockStudiengaenge),
  }),
  useTermineFuerEndpunkte: () => mockTermineQuery,
}));

function termin(over: Record<string, unknown>) {
  return {
    courseId: 'INF999',
    name: 'Mathematik für Informatik 3',
    courseType: 'V',
    lecturerName: 'Prof. Beispiel',
    studentSet: '*',
    roomId: 'A.1.01',
    weekday: 'Mon',
    timeBeginMin: 480,
    timeEndMin: 570,
    gueltigVon: null,
    gueltigBis: null,
    grade: '2',
    ...over,
  };
}

// Modul „Mathematik für Informatik 3": V hat genau einen Slot (wird
// vorbelegt), Ü hat zwei Slots — einer passt zur Gruppenkennung C8.
const MATHE3_V = termin({});
const MATHE3_UE_FREMD = termin({
  courseType: 'Ü',
  studentSet: 'A-B',
  weekday: 'Tue',
  timeBeginMin: 600,
  timeEndMin: 690,
});
const MATHE3_UE_EIGEN = termin({
  courseType: 'Ü',
  studentSet: 'C5-E',
  weekday: 'Tue',
  timeBeginMin: 720,
  timeEndMin: 810,
});
const MODUL_KEY = 'INF999|2';

function offiziellerEintrag(over: Record<string, unknown>) {
  return {
    id: 'bestehend-1',
    kind: 'offiziell',
    deaktiviertBis: null,
    color: '#1E88E5',
    weekday: 'Mon',
    timeBeginMin: 480,
    timeEndMin: 570,
    gruppenzugehoerig: true,
    abweichendeGruppe: false,
    akzeptierteKonflikte: [],
    gueltigVon: null,
    gueltigBis: null,
    courseId: 'INF999',
    name: 'Mathematik für Informatik 3',
    courseType: 'V',
    lecturerName: 'Prof. Beispiel',
    studentSet: '*',
    roomId: 'A.1.01',
    ...over,
  };
}

beforeEach(() => {
  mockBerechtigt = true;
});

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  __resetAnsichtEinstellungenForTest();
  __resetPlanungAktionForTest();
  mockStudiengaengeZustand = undefined;
  mockRegistrierungen.length = 0;
  letztePreventRemove = null;
  mockParams = { module: MODUL_KEY };
  mockEinrichtung = { endpunkte: ['INPBPI'], gruppenkennung: 'C8' };
  mockEntries = [];
  mockStudiengaenge = [{ sname: 'INPBPI', name: 'Bachelor Informatik', grades: ['2'], po: '2019' }];
  mockTermineQuery = {
    termine: [MATHE3_V, MATHE3_UE_FREMD, MATHE3_UE_EIGEN],
    perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine: [MATHE3_V, MATHE3_UE_FREMD, MATHE3_UE_EIGEN] }],
    alleGeladen: true,
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: jest.fn(),
  };
});

afterEach(cleanup);

function renderScreen() {
  return render(
    <ThemeProvider>
      <PlanungScreen />
      <PlanungSpeichernZugang />
    </ThemeProvider>,
  );
}

describe('Gruppenkennung verpflichtend vor dem Planungsmodus', () => {
  it('zeigt ohne gesetzte Kennung statt des Planungsmodus den Weg auf den Schritt zur Gruppenkennung', () => {
    mockEinrichtung = { endpunkte: ['INPBPI'], gruppenkennung: null };
    renderScreen();

    expect(screen.getByText('Gruppenkennung fehlt')).toBeTruthy();
    // Der Planungsmodus selbst bleibt verschlossen.
    expect(screen.queryByText(/08:00–09:30/)).toBeNull();

    fireEvent.press(screen.getByLabelText('Gruppenkennung festlegen'));
    expect(mockRouter.push).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/gruppenkennung' }),
    );
  });

  it('öffnet den Planungsmodus, sobald eine Kennung gesetzt ist', () => {
    renderScreen();
    expect(screen.queryByText('Gruppenkennung fehlt')).toBeNull();
  });
});

describe('Wege und Übergänge: kein doppelter Zugang zur Modulauswahl', () => {
  it('bietet keinen Verweis „Zur Modulauswahl" mehr — die Modulauswahl bleibt über den Zurück-Weg der Kopfzeile erreichbar', () => {
    renderScreen();
    expect(screen.queryByLabelText('Zur Modulauswahl')).toBeNull();
    expect(screen.queryByText('Zur Modulauswahl')).toBeNull();
  });
});

describe('Planungsmodus mit Wochentagsgliederung', () => {
  it('zeigt die Termine der gewählten Module nach Wochentagen gegliedert, je Wochentag aufsteigend nach Beginnzeit', () => {
    renderScreen();

    // Montag ist zunächst aktiv: die Vorlesung (V) liegt dort.
    expect(screen.getByText(/08:00–09:30/)).toBeTruthy();
    expect(screen.queryByText(/10:00–11:30/)).toBeNull();

    fireEvent.press(screen.getByLabelText('Dienstag'));
    const zeit1 = screen.getByText(/10:00–11:30/);
    const zeit2 = screen.getByText(/12:00–13:30/);
    expect(zeit1).toBeTruthy();
    expect(zeit2).toBeTruthy();
  });

  it('bleibt bei bestehendem Plan erneut erreichbar, ohne dass die Modulauswahl wiederholt werden muss', () => {
    mockParams = {}; // kein Routenparameter — wie bei einem erneuten Aufruf
    mockEntries = [offiziellerEintrag({})];
    renderScreen();

    expect(screen.getAllByText(/Mathematik für Informatik 3/).length).toBeGreaterThan(0);
  });
});

describe('Hervorhebung der eigenen Gruppe im Planungsmodus', () => {
  it('hebt einen Termin der eigenen Gruppe hervor, zusätzlich zur Farbe über Text', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));

    expect(screen.getByLabelText('C8, eigene Gruppe')).toBeTruthy();
  });

  it('zeigt einen gruppenfremden Termin weiterhin und lässt seine Wahl zu', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));

    const fremderTermin = screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/);
    expect(fremderTermin).toBeTruthy();
    fireEvent.press(fremderTermin);
    expect(fremderTermin.props.accessibilityState.checked).toBe(true);
  });
});

describe('Leiste der ausstehenden Veranstaltungen', () => {
  it('nennt eine an einem anderen Wochentag liegende, noch nicht eingeplante Veranstaltung beim Namen und springt dorthin', () => {
    renderScreen();

    expect(screen.getByLabelText('Mathematik für Informatik 3 Ü')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Mathematik für Informatik 3 Ü'));

    expect(screen.getByLabelText('Dienstag').props.accessibilityState.selected).toBe(true);
  });

  // Requirement „Leiste der ausstehenden Veranstaltungen": Sprungziel ist der
  // erste Slot der eigenen Gruppe, sonst der erste Slot der Liste
  // (design.md, Entscheidung 10) — Prüfprotokoll 2026-09-09. MATHE3_UE_EIGEN
  // (`C5-E`, passt zu Gruppenkennung `C8`) steht in `termine` NACH
  // MATHE3_UE_FREMD — die reine Eingabereihenfolge träfe den falschen Slot.
  it('springt zum ersten Slot der eigenen Gruppe, nicht zum ersten Slot der Liste', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Mathematik für Informatik 3 Ü'));

    const zeile = () => StyleSheet.flatten(screen.getByTestId(/^zeile-INF999\|Ü\|Tue\|720\|810/).props.style);
    expect(zeile().borderWidth).toBe(3);
  });

  it('hebt das Sprungziel kurzzeitig hervor und kehrt danach von selbst in den Normalzustand zurück', async () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Mathematik für Informatik 3 Ü'));

    const zeile = () => StyleSheet.flatten(screen.getByTestId(/^zeile-INF999\|Ü\|Tue\|720\|810/).props.style);
    expect(zeile().borderWidth).toBe(3);

    await waitFor(() => expect(zeile().borderWidth).not.toBe(3), { timeout: 3000 });
  });

  it('springt zum ersten Slot der Liste, wenn keiner der eigenen Gruppe zuzuordnen ist', () => {
    mockEinrichtung = { endpunkte: ['INPBPI'], gruppenkennung: 'Z9' };
    renderScreen();
    fireEvent.press(screen.getByLabelText('Mathematik für Informatik 3 Ü'));

    const zeile = () => StyleSheet.flatten(screen.getByTestId(/^zeile-INF999\|Ü\|Tue\|600\|690/).props.style);
    expect(zeile().borderWidth).toBe(3);
  });

  it('meldet, dass nichts mehr aussteht, sobald jede Veranstaltungsart mindestens einen Termin trägt', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));

    expect(screen.getByText('Nichts steht mehr aus')).toBeTruthy();
  });
});

describe('Ausdrückliches Sichern der Planung', () => {
  it('lässt den persönlichen Plan vor dem Sichern unverändert und weist die Änderung als ungesichert aus', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));

    expect(mockMehrereUebernehmen).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden')).toBeTruthy();
  });

  it('übernimmt beim Sichern sämtliche getroffenen Entscheidungen gemeinsam in den persönlichen Plan', async () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));

    fireEvent.press(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden'));

    expect(mockMehrereUebernehmen).toHaveBeenCalledTimes(1);
    const [hinzuzufuegen] = mockMehrereUebernehmen.mock.calls[0]!;
    // Die vorbelegte Vorlesung (Montag) UND die frisch gewählte Übung (Dienstag)
    // wirken gemeinsam in einem Schreibvorgang.
    expect(hinzuzufuegen).toHaveLength(2);
    // Requirement „Ausdrückliches Sichern der Planung": nach dem Sichern
    // wechselt das System in die Wochenansicht — seit Change
    // `planungsmodus-sichern-absturz` (design.md Entscheidung 2) einen Frame
    // später, damit die Kopfzeilen-Mutation vor der Fragment-Transaktion
    // abgeschlossen ist.
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/'));
  });

  // Change `planungsmodus-sichern-absturz`, design.md Entscheidung 1: auf
  // Android stürzte die App nach dem Sichern ab, weil dieser Bildschirm die
  // Kopfzeilen-Aktion erneut anmeldete, während die Navigation aus dem
  // `(schedule)`-Stack heraus bereits lief.
  it('meldet die Kopfzeilen-Aktion beim Sichern ab und registriert sie danach nicht erneut', async () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));
    expect(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden')).toBeTruthy();

    mockRegistrierungen.length = 0;
    fireEvent.press(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden'));

    // Ab hier verändert der Bildschirm die Kopfzeile nur noch ein einziges Mal:
    // hin zu `null`. Keine weitere Anmeldung einer Aktion.
    expect(mockRegistrierungen.length).toBeGreaterThan(0);
    expect(mockRegistrierungen.every((aktion) => aktion === null)).toBe(true);
    expect(screen.queryByLabelText('Auswahl verwerfen')).toBeNull();
    expect(screen.queryByLabelText('Planung sichern')).toBeNull();

    // Auch über den Frame-Versatz der Navigation hinaus bleibt es dabei.
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/'));
    expect(mockRegistrierungen.every((aktion) => aktion === null)).toBe(true);
    expect(screen.queryByLabelText('Auswahl verwerfen')).toBeNull();
  });

  it('weist ohne jede Änderung keine ungesicherten Änderungen aus', () => {
    // Beide Veranstaltungsarten sind bereits gespeichert — nichts ist vorzubelegen.
    mockEntries = [
      offiziellerEintrag({ id: 'v', courseType: 'V', weekday: 'Mon', timeBeginMin: 480, timeEndMin: 570 }),
      offiziellerEintrag({
        id: 'ue',
        courseType: 'Ü',
        weekday: 'Tue',
        timeBeginMin: 720,
        timeEndMin: 810,
        studentSet: 'C5-E',
      }),
    ];
    renderScreen();

    expect(screen.getByLabelText('Planung sichern')).toBeTruthy();
    expect(screen.queryByLabelText('Planung sichern — ungesicherte Änderungen vorhanden')).toBeNull();
  });
});

// Requirement „Farbwahl je Termin": Farbautomatik abschaltbar. Ein im
// Planungsmodus gewählter Termin speichert seit dem Prüfprotokoll vom
// 2026-09-09 (Abschnitt 3) immer die automatisch vergebene Farbe; die neutrale
// Fläche entsteht erst in der Darstellung, damit das Abschalten umkehrbar
// bleibt und auch einen bestehenden Plan erfasst.
describe('Farbautomatik im Planungsmodus', () => {
  it('speichert auch bei abgeschalteter Farbautomatik die automatische Farbe, damit das Wiedereinschalten wirkt', async () => {
    await writeJson('scheduleViewSettings', { zeitachse: true, sprungZuHeute: true, farbautomatik: false });
    __resetAnsichtEinstellungenForTest();
    renderScreen();
    // Die Ansichtseinstellungen laden asynchron (`ansichtEinstellungen.ts`) —
    // ein Makrotask-Umlauf lässt alle anstehenden Mikrotasks zuvor abarbeiten.
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));

    fireEvent.press(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden'));

    await waitFor(() => expect(mockMehrereUebernehmen).toHaveBeenCalledTimes(1));
    const [hinzuzufuegen] = mockMehrereUebernehmen.mock.calls[0]!;
    const ue = hinzuzufuegen.find((e: { courseType: string }) => e.courseType === 'Ü');
    expect(ue.color).not.toBe(SCHEDULE_NEUTRAL);
    expect(ue.farbeVonNutzer).not.toBe(true);
    expect(anzeigeFarbe(ue, false)).toBe(SCHEDULE_NEUTRAL);
    expect(anzeigeFarbe(ue, true)).toBe(ue.color);
  });
});

describe('Rückfrage beim Verlassen mit ungesicherten Änderungen', () => {
  it('fragt beim Verlassen mit ungesicherten Änderungen nach und bietet Sichern, Verwerfen und Zurückkehren an', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));

    expect(letztePreventRemove!.verhindern).toBe(true);
    act(() => letztePreventRemove!.callback({ data: { action: { type: 'POP' } } }));

    expect(screen.getByText('Es gibt ungesicherte Änderungen. Was möchtest du tun?')).toBeTruthy();
    expect(screen.getByText('Sichern')).toBeTruthy();
    expect(screen.getByText('Verwerfen')).toBeTruthy();
    expect(screen.getByText('Zurück zur Bearbeitung')).toBeTruthy();
  });

  it('verlässt den Planungsmodus ohne Rückfrage, wenn nichts geändert wurde', () => {
    mockEntries = [
      offiziellerEintrag({ id: 'v', courseType: 'V' }),
      offiziellerEintrag({ id: 'ue', courseType: 'Ü', weekday: 'Tue', timeBeginMin: 720, timeEndMin: 810, studentSet: 'C5-E' }),
    ];
    renderScreen();

    expect(letztePreventRemove!.verhindern).toBe(false);
  });

  it('bleibt bei „Zurück zur Bearbeitung" im Planungsmodus mit sämtlichen ungesicherten Änderungen erhalten', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));
    act(() => letztePreventRemove!.callback({ data: { action: { type: 'POP' } } }));

    fireEvent.press(screen.getByText('Zurück zur Bearbeitung'));

    expect(screen.queryByText('Es gibt ungesicherte Änderungen. Was möchtest du tun?')).toBeNull();
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/).props.accessibilityState.checked).toBe(
      true,
    );
  });
});

// Requirement „Kennzeichnung des Planungsstands je Veranstaltung", Prüfung
// gegen Aufgabe 5.4: Der stille Fehlschlag der bisherigen Kursauswahl
// (`artUmschalten` wählte wortlos keinen Slot, wenn keiner zur Gruppenkennung
// passte) kann hier nicht mehr auftreten — der Planungsmodus fragt nie nach
// der Gruppenkennung ab, sondern zeigt jede Veranstaltungsart mit all ihren
// Slots, gleich ob einer zur Kennung passt oder nicht.
describe('Kennzeichnung des Planungsstands je Veranstaltung', () => {
  it('eine Veranstaltungsart ohne zur Gruppenkennung passenden Slot erscheint sichtbar als offen, nicht stillschweigend unverändert', () => {
    mockEinrichtung = { endpunkte: ['INPBPI'], gruppenkennung: 'X9' }; // passt zu keinem der Ü-Slots
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));

    const fremd = screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/);
    const eigen = screen.getByLabelText(/12:00–13:30 Mathematik für Informatik 3 Ü/);
    expect(fremd.props.accessibilityState.checked).toBe(false);
    expect(eigen.props.accessibilityState.checked).toBe(false);
    expect(screen.getByLabelText('Mathematik für Informatik 3 Ü')).toBeTruthy(); // Leiste der Ausstehenden
  });
});

describe('Zweckbestimmung eigener Termine', () => {
  it('bietet den Bedienweg zum Anlegen eigener Termine im Planungsmodus über die Leiste der Ausstehenden an', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Eigenen Termin anlegen'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/termin',
      params: { wochentag: 'Mon', planung: '1' },
    });
  });

  it('bietet genau einen Bedienweg zum Anlegen — keinen zweiten Knopf unter der Terminliste', () => {
    renderScreen();
    expect(screen.getAllByLabelText('Eigenen Termin anlegen')).toHaveLength(1);
  });
});

describe('Verwerfen der Auswahl im Planungsmodus', () => {
  it('setzt den Zwischenstand nach Bestätigung auf den gesicherten Plan zurück', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));
    expect(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Auswahl verwerfen'));
    fireEvent.press(screen.getByText('Verwerfen'));

    expect(screen.getByLabelText('Planung sichern')).toBeTruthy();
    expect(mockMehrereUebernehmen).not.toHaveBeenCalled();
  });

  it('bricht das Verwerfen ab und behält alle Entscheidungen', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));

    fireEvent.press(screen.getByLabelText('Auswahl verwerfen'));
    fireEvent.press(screen.getByText('Abbrechen'));

    expect(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden')).toBeTruthy();
    expect(
      screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/).props.accessibilityState.checked,
    ).toBe(true);
  });

  it('lässt den gesicherten Plan beim Verwerfen unberührt', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));

    fireEvent.press(screen.getByLabelText('Auswahl verwerfen'));
    fireEvent.press(screen.getByText('Verwerfen'));

    expect(mockMehrereUebernehmen).not.toHaveBeenCalled();
  });
});

describe('Kennzeichnung gewählter Termine im Planungsmodus', () => {
  it('zeigt einen gewählten Termin mit dem Auswahlsymbol', () => {
    renderScreen();
    const gewaehlt = screen.getByLabelText(/08:00–09:30/);
    expect(gewaehlt.props.accessibilityState.checked).toBe(true);
  });

  it('zeigt einen nicht gewählten Termin ohne das Auswahlsymbol', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    const nichtGewaehlt = screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/);
    expect(nichtGewaehlt.props.accessibilityState.checked).toBe(false);
  });

  // Change `planungsmodus-mehrfachauswahl-defekt` (Gerätetest 2026-09-09, Issue
  // #68): Live-Bestand von INT-002 am 2026-09-11, `INPBPI` — zwei
  // Parallelgruppen zur selben Zeit, verschieden in Name und Raum.
  it('wählt beim Antippen genau die angetippte Zeile, nicht eine gleichzeitige Parallelgruppe', () => {
    const englisch1 = termin({ courseId: '41102', name: 'Technisches Englisch 1', courseType: 'SV', studentSet: 'A-P', lecturerName: 'Feldman', roomId: 'C.E.41', timeBeginMin: 855, timeEndMin: 950 });
    const englisch10 = { ...englisch1, name: 'Technisches Englisch 10', lecturerName: 'Morovvatdar', roomId: 'C.E.42' };
    mockParams = { module: '41102|2' };
    mockTermineQuery = {
      ...mockTermineQuery,
      perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine: [englisch1, englisch10] }],
    };
    renderScreen();

    const [zeile1, zeile10] = screen.getAllByLabelText(/14:15–15:50 Technisches Englisch \d+ SV/);
    fireEvent.press(zeile1!);

    expect(screen.getAllByLabelText(/14:15–15:50 Technisches Englisch \d+ SV/)[0]!.props.accessibilityState.checked).toBe(true);
    expect(screen.getAllByLabelText(/14:15–15:50 Technisches Englisch \d+ SV/)[1]!.props.accessibilityState.checked).toBe(false);
    expect(zeile10).toBeTruthy();
  });

  // design.md, Entscheidung 3: derselbe Termin aus zwei Endpunkten mit
  // verschiedenem Fachsemester bildet zwei Module, bleibt aber ein Slot.
  it('führt denselben Termin in zwei gewählten Modulen als je eigene Zeile und übernimmt ihn einmal', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const fs4 = termin({ courseId: '46813', name: 'Informationssicherheit', grade: '4' });
    const fs6 = { ...fs4, grade: '6' };
    mockParams = { module: '46813|4,46813|6' };
    mockEinrichtung = { endpunkte: ['INPBPI', 'INPBDS'], gruppenkennung: 'C8' };
    mockStudiengaenge = [
      { sname: 'INPBPI', name: 'Bachelor Informatik', grades: ['4'], po: '2019' },
      { sname: 'INPBDS', name: 'Bachelor Informatik Data Science', grades: ['6'], po: '2019' },
    ];
    mockTermineQuery = {
      ...mockTermineQuery,
      perEndpunkt: [
        { sname: 'INPBPI', name: 'Bachelor Informatik', termine: [fs4] },
        { sname: 'INPBDS', name: 'Bachelor Informatik Data Science', termine: [fs6] },
      ],
    };
    renderScreen();

    const zeilen = screen.getAllByLabelText(/08:00–09:30 Informationssicherheit V/);
    expect(zeilen).toHaveLength(2);
    expect(zeilen.every((z) => z.props.accessibilityState.checked)).toBe(true);
    expect(errorSpy.mock.calls.some((aufruf) => String(aufruf[0]).includes('same key'))).toBe(false);
    errorSpy.mockRestore();

    fireEvent.press(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden'));
    const [hinzuzufuegen] = mockMehrereUebernehmen.mock.calls[0]!;
    expect(hinzuzufuegen).toHaveLength(1);
  });
});

describe('Lehrende Person in der Terminzeile des Planungsmodus', () => {
  it('zeigt die lehrende Person eines Termins in der Terminzeile', () => {
    renderScreen();
    expect(screen.getByText(/Prof\. Beispiel/)).toBeTruthy();
  });

  it('lässt die Angabe ohne Platzhalter aus, wenn keine lehrende Person geführt wird', () => {
    mockTermineQuery = {
      ...mockTermineQuery,
      perEndpunkt: [
        {
          sname: 'INPBPI',
          name: 'Bachelor Informatik',
          termine: [{ ...MATHE3_V, lecturerName: '' }, MATHE3_UE_FREMD, MATHE3_UE_EIGEN],
        },
      ],
    };
    renderScreen();
    expect(screen.queryByText('undefined')).toBeNull();
  });
});

describe('Hinweis bei fehlender konfliktfreier Option', () => {
  it('teilt mit, wenn für eine Veranstaltungsart kein konfliktfreier Termin existiert, statt sie auszublenden', () => {
    // Ein fester Termin belegt bereits beide Zeiten der Übung.
    mockEntries = [
      offiziellerEintrag({ id: 'v', courseType: 'V' }),
      offiziellerEintrag({
        id: 'blockiert',
        courseType: 'PR',
        weekday: 'Tue',
        timeBeginMin: 600,
        timeEndMin: 900,
        studentSet: '*',
      }),
    ];
    renderScreen();

    // Symbol mit erhaltenem accessibilityLabel statt Fließtext (design.md, Entscheidung 9).
    expect(screen.getByLabelText(/Kein konfliktfreier Termin verfügbar/)).toBeTruthy();
    // Die Termine bleiben trotzdem sichtbar und wählbar.
    fireEvent.press(screen.getByLabelText('Dienstag'));
    expect(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/)).toBeTruthy();
  });
});

describe('Unterscheidung abgeleiteter Angaben von Quelldaten', () => {
  it('führt den Planungsstand als Schluss der App in einer eigenen Zeile getrennt von den Quelldaten', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));

    expect(screen.getAllByText('Noch einzuplanen')).toHaveLength(2);
    expect(screen.getAllByText('Ü · A.1.01 · Prof. Beispiel')).toHaveLength(2);
  });
});

// Change `planungsmodus-anzeige` (Gerätetest 2026-09-09, Issue #68).
describe('Kennzeichnung des Planungsstands je Veranstaltungsreihe', () => {
  it('kennzeichnet gewählte, anderweitig eingetragene und offene Termine; jede Zeile behält ihre Kennzeichnung (Issue #123)', () => {
    renderScreen();
    expect(screen.getByText('Eingeplant')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Dienstag'));
    expect(screen.getAllByText('Noch einzuplanen')).toHaveLength(2);

    fireEvent.press(screen.getByLabelText(/12:00–13:30 Mathematik für Informatik 3 Ü/));
    expect(screen.getByText('Eingeplant')).toBeTruthy();
    expect(screen.getByText('Anderweitig eingetragen (1)')).toBeTruthy();
    expect(screen.queryByText('Noch einzuplanen')).toBeNull();

    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));
    expect(screen.getAllByText('Eingeplant (2 Termine)')).toHaveLength(2);
  });
});

describe('Anzeige der zugewiesenen Gruppenkennungen im Planungsmodus', () => {
  it('zeigt die zugewiesenen Kennungen und hebt die eigene hervor', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));

    expect(screen.getByText('A-B')).toBeTruthy();
    expect(screen.getByText('C5-E')).toBeTruthy();
    const eigene = screen.getByLabelText('C8, eigene Gruppe');
    expect(StyleSheet.flatten(eigene.props.style).fontWeight).toBe('700');
    expect(StyleSheet.flatten(screen.getByText('A-B').props.style).fontWeight).toBeUndefined();
  });

  it('zeigt ohne eigene Gruppe die Kennungen ohne Hervorhebung', () => {
    mockEinrichtung = { endpunkte: ['INPBPI'], gruppenkennung: 'Z1' };
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));

    expect(screen.getByText('C5-E')).toBeTruthy();
    expect(screen.queryByLabelText(/eigene Gruppe/)).toBeNull();
  });
});

describe('Unveränderte Modulnamen im Planungsmodus', () => {
  it('zeigt parallele Termine mit ihrer Endzahl', () => {
    const englisch3 = termin({ courseId: '41102', name: 'Technisches Englisch 3', courseType: 'SV', timeBeginMin: 855, timeEndMin: 950 });
    const englisch7 = { ...englisch3, name: 'Technisches Englisch 7', timeBeginMin: 960, timeEndMin: 1050 };
    mockParams = { module: '41102|2' };
    mockTermineQuery = {
      ...mockTermineQuery,
      perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine: [englisch3, englisch7] }],
    };
    renderScreen();

    expect(screen.getByText('14:15–15:50 · Technisches Englisch 3')).toBeTruthy();
    expect(screen.getByText('16:00–17:30 · Technisches Englisch 7')).toBeTruthy();
  });
});

describe('Einstellbare farbliche Hervorhebung im Planungsmodus', () => {
  const hintergrund = (muster: RegExp) =>
    StyleSheet.flatten(screen.getByTestId(new RegExp(`^zeile-.*${muster.source}`)).props.style).backgroundColor;

  it('ist beim ersten Öffnen allein für die eigene Gruppe aktiv', async () => {
    renderScreen();
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
    expect(screen.getByRole('switch', { name: 'Eigene Gruppe' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('switch', { name: 'Konflikte' }).props.accessibilityState.checked).toBe(false);
    expect(screen.getByRole('switch', { name: 'Eingeplante' }).props.accessibilityState.checked).toBe(false);
  });

  it('nimmt beim Abschalten der eigenen Gruppe nur die Farbe, nicht die Kennzeichnung', async () => {
    renderScreen();
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
    fireEvent.press(screen.getByLabelText('Dienstag'));
    expect(hintergrund(/C5-E/)).toBeDefined();

    fireEvent.press(screen.getByRole('switch', { name: 'Eigene Gruppe' }));

    expect(hintergrund(/C5-E/)).toBeUndefined();
    expect(screen.getByLabelText('C8, eigene Gruppe')).toBeTruthy();
  });

  it('hebt bei angeschalteter Konflikt-Hervorhebung kollidierende Termine farblich hervor', async () => {
    const kollision = termin({ courseId: 'INF777', name: 'Sport', courseType: 'V', studentSet: 'A-B', weekday: 'Mon', timeBeginMin: 500, timeEndMin: 560, grade: '2' });
    mockParams = { module: `${MODUL_KEY},INF777|2` };
    mockTermineQuery = {
      ...mockTermineQuery,
      perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine: [MATHE3_V, MATHE3_UE_FREMD, MATHE3_UE_EIGEN, kollision, { ...kollision, weekday: 'Wed' }] }],
    };
    // Zwei Sport-Slots: keiner wird vorbelegt, der am Montag kollidiert.
    mockEntries = [offiziellerEintrag({})];
    renderScreen();
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
    expect(hintergrund(/Sport/)).toBeUndefined();

    fireEvent.press(screen.getByRole('switch', { name: 'Konflikte' }));

    expect(hintergrund(/Sport/)).toBeDefined();
    expect(screen.getByText(/Zeitkonflikt/)).toBeTruthy();
  });
});

describe('Kein Rückweg in den Planungsmodus nach dem Sichern', () => {
  it('kehrt nach dem Sichern auf die vorhandene Wochenansicht zurück, statt eine neue aufzulegen', async () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden'));

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/'));
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe('Wochentagsleiste über die volle Bildschirmbreite', () => {
  it('stellt fünf Wochentage gleich breit dar, ohne waagerechtes Blättern', () => {
    renderScreen();
    for (const tag of ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag']) {
      const eintrag = screen.getByLabelText(tag);
      expect(StyleSheet.flatten(eintrag.props.style).flex).toBe(1);
    }
  });
});

describe('Deaktivierter Termin im Planungsmodus', () => {
  it('führt einen deaktivierten Termin als hinzugefügt und zeigt den deaktivierten Zustand nicht an', () => {
    mockEntries = [offiziellerEintrag({ deaktiviertBis: 'dauerhaft' })];
    renderScreen();

    const zeile = screen.getByLabelText(/08:00–09:30/);
    expect(zeile.props.accessibilityState.checked).toBe(true);
    expect(screen.queryByText(/Deaktiviert/)).toBeNull();
  });
});

describe('Bewusste Übernahme trotz Konflikt', () => {
  it('übernimmt einen Termin trotz erkannter Kollision und kennzeichnet ihn dauerhaft als angenommenen Konflikt', () => {
    mockEntries = [
      offiziellerEintrag({
        id: 'kollidierend',
        courseType: 'PR',
        weekday: 'Tue',
        timeBeginMin: 660,
        timeEndMin: 750,
        studentSet: '*',
      }),
    ];
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));

    fireEvent.press(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden'));

    const [hinzuzufuegen, , aktualisierungen] = mockMehrereUebernehmen.mock.calls[0]!;
    const neuerEintrag = hinzuzufuegen.find((e: any) => e.courseType === 'Ü');
    expect(neuerEintrag.akzeptierteKonflikte).toContain('kollidierend');
    const aktualisierungFuerBestehenden = aktualisierungen.find((a: any) => a.id === 'kollidierend');
    expect(aktualisierungFuerBestehenden.patch.akzeptierteKonflikte).toContain(neuerEintrag.id);
  });
});

describe('Bestätigungsdialoge als Pop-up', () => {
  function offeneDialoge() {
    return screen.UNSAFE_queryAllByType(Modal).filter((m) => m.props.visible);
  }

  it('Rückfrage vor einer zerstörenden Aktion: das Verwerfen der Planung fragt im Pop-up', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));
    fireEvent.press(screen.getByLabelText('Auswahl verwerfen'));

    const dialog = offeneDialoge()[0]!;
    expect(offeneDialoge()).toHaveLength(1);
    expect(within(dialog).getByText('Verwerfen')).toBeTruthy();
  });

  it('Auslösender Bedienweg während der Rückfrage: das Verlassen fragt im Pop-up, Zurück-Taste kehrt zur Bearbeitung zurück', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));
    act(() => letztePreventRemove!.callback({ data: { action: { type: 'POP' } } }));

    const dialog = offeneDialoge()[0]!;
    expect(within(dialog).getByText('Es gibt ungesicherte Änderungen. Was möchtest du tun?')).toBeTruthy();

    act(() => dialog.props.onRequestClose());
    expect(offeneDialoge()).toHaveLength(0);
    expect(mockDispatch).not.toHaveBeenCalled();
  });
});

// Change `planungsmodus-voreinstellungen-anpinnen`: Vorschlag, Anpinnen und
// Rücknahme im Planungsmodus. Ausgangslage: Vorlesung Montag (einziger Slot,
// vorbelegt), Übung Dienstag 10:00 (A-B, fremd) und 12:00 (C5-E, eigene Gruppe C8).
function eigenerTerminAmDienstag(von: number, bis: number) {
  return {
    id: 'job',
    kind: 'eigen',
    title: 'Nebenjob',
    wiederkehrend: true,
    deaktiviertBis: null,
    color: '#000000',
    weekday: 'Tue',
    timeBeginMin: von,
    timeEndMin: bis,
    gruppenzugehoerig: true,
    abweichendeGruppe: false,
    akzeptierteKonflikte: [],
    gueltigVon: null,
    gueltigBis: null,
  };
}

const uebungZehn = () => screen.getByLabelText(/^10:00–11:30 Mathematik für Informatik 3 Ü/);
const uebungZwoelf = () => screen.getByLabelText(/^12:00–13:30 Mathematik für Informatik 3 Ü/);
const gewaehlt = (el: { props: { accessibilityState?: { checked?: boolean } } }) => el.props.accessibilityState?.checked;
const bestehendeUebung = (over: Record<string, unknown> = {}) =>
  offiziellerEintrag({
    id: 'bestehend-ue',
    courseType: 'Ü',
    studentSet: 'A-B',
    weekday: 'Tue',
    timeBeginMin: 600,
    timeEndMin: 690,
    ...over,
  });

describe('Automatischer Planungsvorschlag', () => {
  beforeEach(() => __resetPlanungsEinstellungenForTest());

  it('Vorschlag erzeugen und ändern: der Vorschlag steht im Zwischenstand, ist gekennzeichnet und wirkt erst beim Sichern', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Vorschlag'));
    fireEvent.press(screen.getByLabelText('Dienstag'));

    expect(gewaehlt(uebungZwoelf())).toBe(true);
    expect(gewaehlt(uebungZehn())).toBe(false);
    expect(screen.getByText('· Vom Vorschlag')).toBeTruthy();
    expect(mockMehrereUebernehmen).not.toHaveBeenCalled();

    // Einzeln ändern, bevor der Plan sich ändert.
    fireEvent.press(uebungZwoelf());
    fireEvent.press(uebungZehn());
    expect(gewaehlt(uebungZehn())).toBe(true);
    expect(mockMehrereUebernehmen).not.toHaveBeenCalled();
  });

  it('Nicht angepinnter Termin wird umgelegt, wenn er mit einem eigenen Termin kollidiert', () => {
    mockEntries = [eigenerTerminAmDienstag(570, 630)];
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(uebungZehn());
    fireEvent.press(screen.getByLabelText('Vorschlag'));

    expect(gewaehlt(uebungZehn())).toBe(false);
    expect(gewaehlt(uebungZwoelf())).toBe(true);
  });

  it('Keine konfliktfreie Konstellation: zeigt die beste gefundene und nennt die Beteiligten im Pop-up', () => {
    mockEntries = [eigenerTerminAmDienstag(570, 900)];
    renderScreen();
    fireEvent.press(screen.getByLabelText('Vorschlag'));

    expect(screen.getByText(/Nicht alles passt ohne Konflikt/)).toBeTruthy();
    expect(screen.getByText(/Mathematik für Informatik 3 Ü ↔ Nebenjob/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Verstanden'));
    expect(screen.queryByText(/Nicht alles passt ohne Konflikt/)).toBeNull();
  });

  it('Keine konfliktfreie Konstellation: weist auf die Pflicht-Markierung hin und führt zu ihr', () => {
    mockEntries = [eigenerTerminAmDienstag(570, 900)];
    renderScreen();
    fireEvent.press(screen.getByLabelText('Vorschlag'));

    expect(screen.getByText(/in den Planungseinstellungen als Pflicht/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Zu den Planungseinstellungen'));
    expect(screen.queryByText(/Nicht alles passt ohne Konflikt/)).toBeNull();
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/planung-einstellungen',
      params: { kandidaten: JSON.stringify([[MODUL_KEY, 'Mathematik für Informatik 3']]) },
    });
  });

  it('meldet, wenn der Vorschlag nichts umlegt', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(uebungZwoelf());
    fireEvent.press(screen.getByLabelText('Vorschlag'));
    expect(screen.getByText(/bereits die beste/)).toBeTruthy();
  });

  it('führt über die Werkzeugzeile zu den Planungseinstellungen und nennt die gewählte Voreinstellung', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Planungseinstellungen öffnen, Voreinstellung: Fahrten zur Uni'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/planung-einstellungen',
      params: { kandidaten: JSON.stringify([[MODUL_KEY, 'Mathematik für Informatik 3']]) },
    });
  });
});

// Change `planungsmodus-rangfolge-frei`: eigene Rangfolge und Zeitfenster im Planungsmodus.
describe('Kriterienrangfolge für die Planung', () => {
  beforeEach(() => __resetPlanungsEinstellungenForTest());

  it('Rangfolge selbst ändern: eine eigene Rangfolge erscheint in der Werkzeugzeile als solche', async () => {
    await writeJson('schedulePlanungSettings', { rangfolge: ['anwesenheitszeit', 'uniTage'] });
    renderScreen();
    await waitFor(() =>
      expect(screen.getByLabelText('Planungseinstellungen öffnen, Voreinstellung: Eigene Rangfolge')).toBeTruthy(),
    );
  });
});

describe('Kennzeichnung außerhalb des Zeitfensters', () => {
  beforeEach(() => __resetPlanungsEinstellungenForTest());

  it('Termin außerhalb des Zeitfensters: wird gekennzeichnet, bleibt aber wählbar', async () => {
    await writeJson('schedulePlanungSettings', { zeitfenster: { vonMin: 660, bisMin: 1080 } });
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    // 10:00 beginnt vor 11:00 — gekennzeichnet; 12:00 liegt innerhalb.
    await waitFor(() => expect(screen.getAllByText('· ◷ außerhalb des Zeitfensters')).toHaveLength(1));
    expect(
      within(screen.getByTestId(/^zeile-INF999[|]Ü[|]Tue[|]600[|]690/)).getByText('· ◷ außerhalb des Zeitfensters'),
    ).toBeTruthy();
    fireEvent.press(uebungZehn());
    expect(gewaehlt(uebungZehn())).toBe(true);
  });

  it('ohne Zeitfenster kennzeichnet das System nichts', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    expect(screen.queryByText('· ◷ außerhalb des Zeitfensters')).toBeNull();
  });
});

describe('Anpinnen eines Termins', () => {
  beforeEach(() => __resetPlanungsEinstellungenForTest());

  it('Angepinnter Termin bei erneuter Optimierung: bleibt an seinem Zeitslot und wird mit Pin gesichert', () => {
    mockEntries = [eigenerTerminAmDienstag(570, 630)];
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(uebungZehn());
    fireEvent.press(screen.getByLabelText('Termin anpinnen'));
    expect(screen.getByLabelText('Termin anpinnen').props.accessibilityState).toMatchObject({ checked: true });

    fireEvent.press(screen.getByLabelText('Vorschlag'));
    expect(gewaehlt(uebungZehn())).toBe(true);

    fireEvent.press(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden'));
    const [hinzuzufuegen] = mockMehrereUebernehmen.mock.calls[0]!;
    expect(hinzuzufuegen.find((e: { courseType: string }) => e.courseType === 'Ü')).toMatchObject({
      timeBeginMin: 600,
      angepinnt: true,
    });
  });

  it('pinnt einen bereits gespeicherten Termin an und schreibt den Pin erst beim Sichern', () => {
    mockEntries = [offiziellerEintrag({}), bestehendeUebung()];
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText('Termin anpinnen'));
    expect(mockMehrereUebernehmen).not.toHaveBeenCalled();

    fireEvent.press(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden'));
    const [, entfernen, aktualisierungen] = mockMehrereUebernehmen.mock.calls[0]!;
    expect(entfernen).toEqual([]);
    expect(aktualisierungen).toEqual([{ id: 'bestehend-ue', patch: { angepinnt: true } }]);
  });

  it('Anpinnen zurücknehmen: zweimal umschalten hinterlässt keine ungesicherte Änderung', () => {
    mockEntries = [offiziellerEintrag({}), bestehendeUebung()];
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText('Termin anpinnen'));
    fireEvent.press(screen.getByLabelText('Termin anpinnen'));
    expect(screen.getByLabelText('Planung sichern')).toBeTruthy();
  });
});

describe('Rücknahme einer übernommenen Optimierung', () => {
  beforeEach(() => __resetPlanungsEinstellungenForTest());

  it('Optimierung zurücknehmen: stellt den Termin der eigenen Gruppe wieder her und lässt eigene Termine unverändert', () => {
    mockEntries = [offiziellerEintrag({}), bestehendeUebung(), eigenerTerminAmDienstag(900, 960)];
    renderScreen();
    fireEvent.press(screen.getByLabelText('Nach Gruppe'));
    fireEvent.press(screen.getByLabelText('Dienstag'));
    expect(gewaehlt(uebungZwoelf())).toBe(true);
    expect(gewaehlt(uebungZehn())).toBe(false);

    fireEvent.press(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden'));
    const [hinzuzufuegen, entfernen] = mockMehrereUebernehmen.mock.calls[0]!;
    expect(entfernen).toEqual(['bestehend-ue']);
    expect(hinzuzufuegen).toEqual([expect.objectContaining({ courseType: 'Ü', timeBeginMin: 720 })]);
  });

  it('lässt einen angepinnten Termin bei der Rücknahme stehen', () => {
    mockEntries = [offiziellerEintrag({}), bestehendeUebung({ angepinnt: true })];
    renderScreen();
    fireEvent.press(screen.getByLabelText('Nach Gruppe'));
    expect(screen.getByText(/entspricht bereits der Einteilung/)).toBeTruthy();
  });
});

// Change `planungsmodus-zeitachse`: Zeitachse im Planungsmodus (#67).
describe('Zeitachse im Planungsmodus', () => {
  beforeEach(() => __resetPlanungsEinstellungenForTest());

  // Parallel zur fremden Übung (Dienstag 10:00) eine dritte Gruppe F-H.
  const UEBUNG_PARALLEL = termin({
    courseType: 'Ü',
    studentSet: 'F-H',
    weekday: 'Tue',
    timeBeginMin: 600,
    timeEndMin: 690,
    roomId: 'B.2.02',
  });
  function mitTerminen(termine: ReturnType<typeof termin>[]) {
    mockTermineQuery = {
      ...mockTermineQuery,
      termine,
      perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine }],
    };
  }
  const platz = (studentSet: string, beginn: number) =>
    StyleSheet.flatten(
      screen.getByTestId(new RegExp(`^platz-INF999[|]Ü[|]Tue[|]${beginn}[|].*[|]${studentSet}[|]`)).props.style,
    );
  async function aufZeitachse() {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText('Zeitachse'));
    await waitFor(() => expect(screen.getByTestId('planung-zeitachse')).toBeTruthy());
  }

  it('Auf die Zeitachse umschalten: zeigt die Termine des Tages auf einer proportionalen Achse', async () => {
    await aufZeitachse();
    expect(screen.getByLabelText('Zeitachse').props.accessibilityState).toMatchObject({ checked: true });
    // 10:00–11:30 und 12:00–13:30: 1,5 dp je Minute, die 30 Minuten Pause dazwischen bleiben ungestaucht.
    expect(platz('A-B', 600)).toMatchObject({ top: 0, height: 135 });
    expect(platz('C5-E', 720)).toMatchObject({ top: 180, height: 135 });
    expect(screen.getByText('30 Minuten frei')).toBeTruthy();
  });

  it('Parallele Termine: stehen nebeneinander und nennen ihre Überschneidung', async () => {
    mitTerminen([MATHE3_V, MATHE3_UE_FREMD, UEBUNG_PARALLEL, MATHE3_UE_EIGEN]);
    await aufZeitachse();
    expect(platz('A-B', 600).left).not.toBe(platz('F-H', 600).left);
    expect(platz('A-B', 600).top).toBe(platz('F-H', 600).top);
    expect(screen.getAllByLabelText(/^10:00–11:30 Mathematik für Informatik 3 Ü, überschneidet sich mit 1 Termin/)).toHaveLength(2);
  });

  it('Aufeinanderfolgende Termine: stehen untereinander, nicht daneben', async () => {
    await aufZeitachse();
    expect(platz('C5-E', 720).left).toBe(platz('A-B', 600).left);
    expect(platz('C5-E', 720).top).toBeGreaterThan(platz('A-B', 600).top);
    expect(screen.getByLabelText(/^12:00–13:30 Mathematik für Informatik 3 Ü/).props.accessibilityLabel).not.toMatch(
      /überschneidet/,
    );
  });

  it('Wahl in der Zeitachse: Antippen wählt den Termin, die Wahl gilt auch in der Liste', async () => {
    await aufZeitachse();
    fireEvent.press(screen.getByLabelText(/^12:00–13:30 Mathematik für Informatik 3 Ü/));
    expect(gewaehlt(screen.getByLabelText(/^12:00–13:30 Mathematik für Informatik 3 Ü/))).toBe(true);

    fireEvent.press(screen.getByLabelText('Zeitachse'));
    expect(screen.queryByTestId('planung-zeitachse')).toBeNull();
    expect(gewaehlt(uebungZwoelf())).toBe(true);
  });

  it('Viele parallele Termine: die Achse wird breiter statt die Kacheln zu verbergen', async () => {
    const gruppen = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6'].map((g) =>
      termin({ courseType: 'Ü', studentSet: g, weekday: 'Tue', timeBeginMin: 600, timeEndMin: 690, roomId: g }),
    );
    mitTerminen([MATHE3_V, ...gruppen]);
    await aufZeitachse();
    expect(screen.getAllByLabelText(/überschneidet sich mit 5 Terminen/)).toHaveLength(6);
    // Ohne gemessene Breite: sechs Spalten zu je 120 dp.
    expect(platz('G6', 600)).toMatchObject({ left: 600, width: 120 });
  });

  it('der Sprung aus der Leiste der ausstehenden Veranstaltungen hebt die Kachel in der Zeitachse kurzzeitig hervor', async () => {
    await writeJson('schedulePlanungSettings', { zeitachse: true });
    renderScreen();
    await waitFor(() => expect(screen.getByTestId('planung-zeitachse')).toBeTruthy());
    fireEvent.press(screen.getByLabelText('Mathematik für Informatik 3 Ü'));

    expect(screen.getByLabelText('Dienstag').props.accessibilityState.selected).toBe(true);
    const kachel = () =>
      StyleSheet.flatten(screen.getByTestId(/^kachel-INF999[|]Ü[|]Tue[|]720[|].*[|]C5-E[|]/).props.style);
    expect(kachel().borderWidth).toBe(3);
  });

  it('Darstellung bleibt erhalten: beim erneuten Öffnen erscheint wieder die Zeitachse', async () => {
    await writeJson('schedulePlanungSettings', { zeitachse: true });
    renderScreen();
    await waitFor(() => expect(screen.getByTestId('planung-zeitachse')).toBeTruthy());
  });
});

/** Zustand der Endpunktliste bei ausgefallener Quelle ohne gespeicherten Stand. */
function ausgefallen() {
  return {
    ...mockGeladen(undefined),
    isError: true,
    error: new AppError({ kind: 'server', message: 'error.fbws', retryable: true }),
  };
}

describe('Fehlerzustand bei nicht abrufbarem Bestand des Lehrangebots', () => {
  it('Planungsmodus ohne Termine: zeigt den Fehlerzustand mit Wiederholen statt einer fortdauernden Ladeanzeige', async () => {
    mockTermineQuery = {
      ...mockTermineQuery,
      termine: [],
      perEndpunkt: [],
      alleGeladen: false,
      isError: true,
      error: new AppError({ kind: 'notFound', message: 'error.fbws', status: 404, retryable: false }),
    };
    renderScreen();
    expect(await screen.findByText('Der Stundenplan-Dienst der Hochschule ist gerade nicht erreichbar.')).toBeTruthy();
    expect(screen.queryByText('Wird geladen …')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(mockTermineQuery.refetch).toHaveBeenCalled();
  });

  it('Planungsmodus ohne Endpunktliste: behauptet nicht, es seien keine Module gewählt', async () => {
    mockStudiengaenge = [];
    mockStudiengaengeZustand = ausgefallen();
    mockTermineQuery = { ...mockTermineQuery, termine: [], perEndpunkt: [] };
    renderScreen();
    expect(await screen.findByText('Der Stundenplan-Dienst der Hochschule ist gerade nicht erreichbar.')).toBeTruthy();
    expect(screen.queryByText('Keine Module gewählt')).toBeNull();
  });
});

// Issue #122: Sichtbarer Hinweis mit Grund bei automatischer Vorbelegung eindeutiger Termine.
describe('Hinweis auf automatisch vorbelegte Termine', () => {
  it('zeigt einen schließbaren Hinweis mit Anzahl und Grund, wenn Termine automatisch vorbelegt wurden', () => {
    renderScreen();
    const hinweis = screen.getByTestId('planung-vorbelegt-hinweis');
    expect(hinweis).toBeTruthy();
    expect(
      within(hinweis).getByText(
        '1 Termin wurde automatisch ausgewählt, weil es für diese Veranstaltungsart nur einen Termin gibt.',
      ),
    ).toBeTruthy();
  });

  it('zeigt keinen Hinweis, wenn keine Termine automatisch vorbelegt wurden', () => {
    mockEntries = [offiziellerEintrag({})];
    renderScreen();
    expect(screen.queryByTestId('planung-vorbelegt-hinweis')).toBeNull();
  });

  it('Schließen des Hinweises blendet ihn aus, ohne den vorbelegten Termin abzuwählen', () => {
    renderScreen();
    const montagVorlesung = () => screen.getByLabelText(/08:00–09:30 Mathematik für Informatik 3 V/);
    expect(gewaehlt(montagVorlesung())).toBe(true);
    fireEvent.press(
      within(screen.getByTestId('planung-vorbelegt-hinweis')).getByRole('button', { name: 'Hinweis schließen' }),
    );
    expect(screen.queryByTestId('planung-vorbelegt-hinweis')).toBeNull();
    expect(gewaehlt(montagVorlesung())).toBe(true);
  });
});

const eigenerTerminAm = (over: Record<string, unknown> = {}) => ({ ...eigenerTerminAmDienstag(570, 630), ...over });
const sichernMitAenderungen = () =>
  fireEvent.press(screen.getByLabelText('Planung sichern — ungesicherte Änderungen vorhanden'));

describe('Ausdrückliches Sichern der Planung', () => {
  beforeEach(() => __resetPlanungsEinstellungenForTest());

  const gespeichert = () =>
    offiziellerEintrag({
      color: '#123456',
      angepinnt: true,
      deaktiviertBis: 'dauerhaft',
      gueltigVon: 1000,
      gueltigBis: 4102444800,
      akzeptierteKonflikte: ['anderer'],
    });
  const vorlesung = () => screen.getByLabelText(/^08:00–09:30 Mathematik/);

  it('Abgewählten Termin wieder anwählen: der gespeicherte Eintrag bleibt, nichts ist ungesichert', () => {
    mockEntries = [gespeichert()];
    renderScreen();
    fireEvent.press(vorlesung());
    fireEvent.press(vorlesung());

    expect(gewaehlt(vorlesung())).toBe(true);
    expect(screen.getByLabelText('Planung sichern')).toBeTruthy();
  });

  it('Abgewählten Termin wieder anwählen: das Sichern entfernt ihn nicht und legt keinen zweiten an', () => {
    mockEntries = [gespeichert()];
    renderScreen();
    fireEvent.press(vorlesung());
    fireEvent.press(vorlesung());
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(uebungZehn());
    sichernMitAenderungen();

    const [hinzuzufuegen, entfernen, aktualisierungen] = mockMehrereUebernehmen.mock.calls[0]!;
    expect(entfernen).toEqual([]);
    expect(aktualisierungen).toEqual([]);
    expect(hinzuzufuegen).toEqual([expect.objectContaining({ courseType: 'Ü' })]);
  });
});

describe('Bewusste Übernahme trotz Konflikt', () => {
  beforeEach(() => __resetPlanungsEinstellungenForTest());

  it('Wieder angewählter Termin mit Kollision: hält die Annahme beidseitig fest', () => {
    mockEntries = [
      offiziellerEintrag({}),
      eigenerTerminAm({ weekday: 'Mon', timeBeginMin: 540, timeEndMin: 600, akzeptierteKonflikte: ['alt'] }),
    ];
    renderScreen();
    fireEvent.press(screen.getByLabelText(/^08:00–09:30 Mathematik/));
    fireEvent.press(screen.getByLabelText(/^08:00–09:30 Mathematik/));
    sichernMitAenderungen();

    const [hinzuzufuegen, entfernen, aktualisierungen] = mockMehrereUebernehmen.mock.calls[0]!;
    expect(hinzuzufuegen).toEqual([]);
    expect(entfernen).toEqual([]);
    expect(aktualisierungen).toEqual(
      expect.arrayContaining([
        { id: 'bestehend-1', patch: { akzeptierteKonflikte: ['job'] } },
        { id: 'job', patch: { akzeptierteKonflikte: ['alt', 'bestehend-1'] } },
      ]),
    );
  });
});

describe('Konfliktprüfung paralleler Termine', () => {
  beforeEach(() => __resetPlanungsEinstellungenForTest());

  const zeile = () => within(screen.getByTestId(/^zeile-INF999[|]Ü[|]Tue[|]600[|]690/));
  const dienstag = () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Dienstag'));
  };

  it('kennzeichnet die Kollision mit einem eigenen Termin des gesicherten Plans', () => {
    mockEntries = [eigenerTerminAm()];
    dienstag();

    expect(zeile().getByText(/Zeitkonflikt/)).toBeTruthy();
  });

  it('hält die Übernahme trotz eigenen Termins beidseitig fest und behält dessen bisherige Vermerke', () => {
    mockEntries = [eigenerTerminAm({ akzeptierteKonflikte: ['alt'] })];
    dienstag();
    fireEvent.press(uebungZehn());
    sichernMitAenderungen();

    const [hinzuzufuegen, , aktualisierungen] = mockMehrereUebernehmen.mock.calls[0]!;
    const neu = hinzuzufuegen.find((e: any) => e.courseType === 'Ü');
    expect(neu.akzeptierteKonflikte).toEqual(['job']);
    expect(aktualisierungen).toEqual([{ id: 'job', patch: { akzeptierteKonflikte: ['alt', neu.id] } }]);
  });

  it.each([
    ['ein vergangener einmaliger Termin', { wiederkehrend: false, gueltigVon: 1000, gueltigBis: 1000 }],
    ['ein deaktivierter eigener Termin', { deaktiviertBis: 'dauerhaft' }],
  ])('wertet %s nicht als Kollision', (_fall, over) => {
    mockEntries = [eigenerTerminAm(over)];
    dienstag();

    expect(zeile().queryByText(/Zeitkonflikt/)).toBeNull();
    fireEvent.press(uebungZehn());
    sichernMitAenderungen();
    expect(mockMehrereUebernehmen.mock.calls[0]![2]).toEqual([]);
  });

  it('wertet eine übernommene Prüfung nicht als Kollision', () => {
    mockEntries = [{ ...eigenerTerminAm(), kind: 'pruefung', gueltigVon: 4102444800, gueltigBis: 4102444800 }];
    dienstag();

    expect(zeile().queryByText(/Zeitkonflikt/)).toBeNull();
  });
});

describe('Einrichtung des Stundenplans nur nach Anmeldung', () => {
  const baum = () => (
    <ThemeProvider>
      <PlanungScreen />
      <PlanungSpeichernZugang />
    </ThemeProvider>
  );

  it('zeigt den Planungsmodus ohne Anmeldung nicht, auch mit zwischengespeicherten Terminen', () => {
    mockBerechtigt = false;
    render(baum());

    expect(screen.getByText(/nur für FB4-Angehörige/)).toBeTruthy();
    expect(screen.queryByText(/08:00–09:30/)).toBeNull();
    expect(screen.queryByLabelText(/Planung sichern/)).toBeNull();
    expect(screen.queryByLabelText('Auswahl verwerfen')).toBeNull();
    expect(letztePreventRemove?.verhindern).toBe(false);
  });

  it('Sitzungsablauf während der Planung: ungesicherte Änderungen bleiben, mit Rückfrage beim Verlassen', () => {
    const { rerender } = render(baum());
    fireEvent.press(screen.getByLabelText('Dienstag'));
    fireEvent.press(screen.getByLabelText(/10:00–11:30 Mathematik für Informatik 3 Ü/));

    mockBerechtigt = false;
    rerender(baum());

    expect(screen.queryByText(/nur für FB4-Angehörige/)).toBeNull();
    expect(screen.getByText(/10:00–11:30/)).toBeTruthy();
    expect(letztePreventRemove?.verhindern).toBe(true);
    act(() => letztePreventRemove!.callback({ data: { action: { type: 'GO_BACK' } } }));
    expect(screen.getByText('Es gibt ungesicherte Änderungen. Was möchtest du tun?')).toBeTruthy();

    fireEvent.press(screen.getByLabelText(/Planung sichern/));
    expect(mockMehrereUebernehmen).toHaveBeenCalled();
  });

  it('Sitzungsablauf ohne ungesicherte Änderungen: die Sperre greift', () => {
    // Die Vorlesung steht schon im Plan — nichts wird vorbelegt.
    mockEntries = [offiziellerEintrag({})];
    const { rerender } = render(baum());

    mockBerechtigt = false;
    rerender(baum());

    expect(screen.getByText(/nur für FB4-Angehörige/)).toBeTruthy();
    expect(screen.queryByLabelText(/Planung sichern/)).toBeNull();
  });
});
