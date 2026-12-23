import { useEffect as mockUseEffect } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Modal } from 'react-native';

import { AppError } from '@/errors/AppError';
import { ThemeProvider } from '@/theme';
import { __resetModulauswahlAktionForTest } from '../modulauswahlAktion';
import { __leseWeiterAktionForTest, __resetWeiterAktionForTest } from '../weiterAktion';
import { ModulauswahlVerwerfenZugang } from '../ui/ModulauswahlVerwerfenZugang';
import { CourseSelectionScreen } from './CourseSelectionScreen';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
// `useFocusEffect` (expo-router) verhält sich hier wie `useEffect`: Ohne
// echten Navigations-Stapel gibt es keinen Fokuswechsel zu simulieren — der
// Bildschirm ist beim Rendern schlicht fokussiert.
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => void | (() => void)) => mockUseEffect(effect, [effect]),
}));

let mockBerechtigt = true;
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: mockBerechtigt ? 'signed-in' : 'signed-out', istFb4Angehoerig: mockBerechtigt }),
}));

let mockEinrichtung: any;
let mockEntries: any[];
const mockEntfernen = jest.fn();

jest.mock('../einrichtung', () => ({
  useEinrichtung: () => ({ einrichtung: mockEinrichtung, loaded: true }),
}));

jest.mock('../planStore', () => ({
  useScheduleEntries: () => ({ entries: mockEntries, loaded: true, entfernen: mockEntfernen }),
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

const termin = (over: Record<string, unknown>) => ({
  courseId: '43051',
  name: 'Softwaretechnik 1',
  courseType: 'V',
  lecturerName: 'Prof. Beispiel',
  studentSet: '*',
  roomId: 'A.2.02',
  weekday: 'Mon',
  timeBeginMin: 480,
  timeEndMin: 570,
  gueltigVon: null,
  gueltigBis: null,
  grade: '2',
  ...over,
});

const SOFTWARETECHNIK_V = termin({});
const SOFTWARETECHNIK_UE = termin({ courseType: 'Ü', studentSet: 'C-D' });
const TUTORIUM = termin({
  courseId: '99001',
  name: 'Tutorium Mathematik',
  lecturerName: 'Tutor Beispiel',
  grade: '0',
});

function perEndpunkt() {
  return [
    { sname: 'INPBPI', name: 'Bachelor Informatik (StgPO 2019)', termine: [SOFTWARETECHNIK_V, SOFTWARETECHNIK_UE] },
    { sname: 'TUPB', name: 'Tutorien', termine: [TUTORIUM] },
  ];
}

beforeEach(() => {
  jest.clearAllMocks();
  __resetModulauswahlAktionForTest();
  __resetWeiterAktionForTest();
  mockBerechtigt = true;
  mockStudiengaengeZustand = undefined;
  mockEinrichtung = { endpunkte: ['INPBPI', 'TUPB'], gruppenkennung: 'C8' };
  mockEntries = [];
  mockStudiengaenge = [
    { sname: 'INPBPI', name: 'Bachelor Informatik (StgPO 2019)', grades: ['2', '4', '6'], po: '2019' },
    { sname: 'TUPB', name: 'Tutorien', grades: ['0'], po: null },
  ];
  mockTermineQuery = {
    termine: [SOFTWARETECHNIK_V, SOFTWARETECHNIK_UE, TUTORIUM],
    perEndpunkt: perEndpunkt(),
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
      <CourseSelectionScreen />
      <ModulauswahlVerwerfenZugang />
    </ThemeProvider>,
  );
}

// Der Weiter-Bedienweg sitzt in der Kopfzeile (`_layout.tsx`), also außerhalb
// des Bildschirms. Hier wird geprüft, was der Bildschirm anmeldet; dass das
// Kopfzeilen-Symbol daran hängt, prüft `WeiterZugang.test.tsx`.
const weiterAktion = __leseWeiterAktionForTest;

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
    courseId: '43051',
    name: 'Softwaretechnik 1',
    courseType: 'V',
    lecturerName: 'Prof. Beispiel',
    studentSet: '*',
    roomId: 'A.2.02',
    ...over,
  };
}

describe('Gliederung des Auswahlbestands', () => {
  it('Auswahlbestand öffnen: zeigt zunächst die Module zur Auswahl, ohne Veranstaltungsarten oder Gruppen-Slots', () => {
    renderScreen();
    expect(screen.getByText('Softwaretechnik 1')).toBeTruthy();
    expect(screen.getByText('Tutorium Mathematik')).toBeTruthy();
    expect(screen.queryByLabelText('V übernehmen')).toBeNull();
    expect(screen.queryByLabelText(/Mo.*C-D/)).toBeNull();
  });
});

describe('Eigener Schritt für die Gruppenkennung nach der Modulauswahl', () => {
  it('Nach der Modulauswahl: führt auf den Schritt zur Gruppenkennung, bevor der Planungsmodus erreichbar ist', async () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Softwaretechnik 1'));

    expect(weiterAktion()?.freigegeben).toBe(true);
    weiterAktion()?.weiter();

    // Das Kopfzeilen-Symbol ist sofort abgemeldet, der Sprung folgt einen Frame
    // später (Change `weiter-bedienweg-absturzschutz`, design.md Entscheidung 2).
    expect(weiterAktion()).toBeNull();
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: '/gruppenkennung',
        params: { module: '43051|2' },
      }),
    );
    expect(mockRouter.push).not.toHaveBeenCalledWith(expect.objectContaining({ pathname: '/planung' }));
  });

  it('bleibt zurückgenommen und führt nicht weiter, solange kein Modul angekreuzt ist', () => {
    renderScreen();
    expect(weiterAktion()?.freigegeben).toBe(false);
    weiterAktion()?.weiter();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('führt den Weg nicht mehr am Seitenende, sondern allein in der Kopfzeile', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Softwaretechnik 1'));
    expect(screen.queryByLabelText('Weiter zur Planung')).toBeNull();
  });
});

describe('Modulauswahl ohne Veranstaltungsart und Gruppen-Slot', () => {
  it('Modul angekreuzt: führt es als Kandidat für die Planung, ohne eine Veranstaltungsart oder einen Gruppen-Slot zu erfragen', () => {
    renderScreen();
    const zeile = screen.getByLabelText('Softwaretechnik 1');
    expect(zeile.props.accessibilityState.checked).toBe(false);

    fireEvent.press(zeile);
    expect(screen.getByLabelText('Softwaretechnik 1').props.accessibilityState.checked).toBe(true);
    expect(screen.queryByLabelText('V übernehmen')).toBeNull();
    expect(screen.queryByLabelText('Übernehmen')).toBeNull();
  });

  it('gliedert die Module nach Fachsemester bzw. Endpunktname als Abschnitt', () => {
    renderScreen();
    // Jeder Abschnittstitel erscheint doppelt: als Chip der Abschnittsnavigation und als Überschrift.
    expect(screen.getAllByText('Fachsemester 2').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Tutorien').length).toBeGreaterThan(0); // Abschnittsüberschrift für TUPB (kein Fachsemester)
  });

  it('bietet kein eigenständiges Fachsemester-Filterelement — die Abschnittsgliederung ist die einzige Navigation', () => {
    renderScreen();
    expect(screen.queryByText('Alle Fachsemester')).toBeNull();
    expect(screen.queryByText('Filter zurücksetzen')).toBeNull();
  });
});

describe('Freitextsuche im Auswahlbestand', () => {
  it('zeigt bei fehlendem Treffer den Leerzustand mit Filterhinweis', () => {
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Suche nach Bezeichnung, Modulnummer oder Lehrperson'), 'Nichts davon');
    expect(screen.getByText('Keine Treffer')).toBeTruthy();
    expect(screen.queryByText('Softwaretechnik 1')).toBeNull();
  });

  it('findet ein Modul über einen Teil der Bezeichnung', () => {
    renderScreen();
    fireEvent.changeText(screen.getByLabelText('Suche nach Bezeichnung, Modulnummer oder Lehrperson'), 'software');
    expect(screen.getByText('Softwaretechnik 1')).toBeTruthy();
    expect(screen.queryByText('Tutorium Mathematik')).toBeNull();
  });
});

describe('Abwahl eines Moduls mit vorhandenen Planeinträgen', () => {
  it('Modul mit Planeinträgen abgewählt: erfragt, ob die Termine mit entfernt werden sollen, vorbelegt auf „nein"', () => {
    mockEntries = [offiziellerEintrag({ id: 'bestehend-1' })];
    renderScreen();

    fireEvent.press(screen.getByLabelText('Softwaretechnik 1'));
    expect(screen.getByText(/stehen bereits Termine/)).toBeTruthy();
    // Vorbelegt auf „nein": ohne weiteres Zutun bleibt der Eintrag unangetastet.
    expect(mockEntfernen).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Softwaretechnik 1').props.accessibilityState.checked).toBe(true);
  });

  it('Termine sollen bleiben: bestätigt die Abwahl ohne Entfernen, die Termine bleiben im Plan erhalten', () => {
    mockEntries = [offiziellerEintrag({ id: 'bestehend-1' })];
    renderScreen();

    fireEvent.press(screen.getByLabelText('Softwaretechnik 1'));
    fireEvent.press(screen.getByText('Nein, nur abwählen'));

    expect(mockEntfernen).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Softwaretechnik 1').props.accessibilityState.checked).toBe(false);
  });

  it('entfernt die Termine, wenn dem ausdrücklich zugestimmt wird', () => {
    mockEntries = [offiziellerEintrag({ id: 'bestehend-1' })];
    renderScreen();

    fireEvent.press(screen.getByLabelText('Softwaretechnik 1'));
    fireEvent.press(screen.getByText('Ja, Termine entfernen'));

    expect(mockEntfernen).toHaveBeenCalledWith('bestehend-1');
  });

  it('Modul ohne Planeinträge abgewählt: entfällt die Rückfrage, die Abwahl wirkt unmittelbar', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Softwaretechnik 1')); // ankreuzen
    fireEvent.press(screen.getByLabelText('Softwaretechnik 1')); // wieder abwählen — keine Planeinträge vorhanden

    expect(screen.queryByText(/stehen bereits Termine/)).toBeNull();
    expect(screen.getByLabelText('Softwaretechnik 1').props.accessibilityState.checked).toBe(false);
  });
});

describe('Verwerfen der Modulauswahl', () => {
  it('nimmt nach Bestätigung sämtliche Modulhaken auf einmal zurück', () => {
    renderScreen();
    fireEvent.press(screen.getByLabelText('Softwaretechnik 1'));
    fireEvent.press(screen.getByLabelText('Tutorium Mathematik'));

    fireEvent.press(screen.getByLabelText('Auswahl verwerfen'));
    fireEvent.press(screen.getByText('Verwerfen'));

    expect(screen.getByLabelText('Softwaretechnik 1').props.accessibilityState.checked).toBe(false);
    expect(screen.getByLabelText('Tutorium Mathematik').props.accessibilityState.checked).toBe(false);
  });

  it('fragt bei verworfenen Modulen mit Planeinträgen nach deren Verbleib, wie die Abwahl eines einzelnen Moduls', () => {
    mockEntries = [offiziellerEintrag({ id: 'bestehend-1' })];
    renderScreen();
    fireEvent.press(screen.getByLabelText('Softwaretechnik 1'));

    fireEvent.press(screen.getByLabelText('Auswahl verwerfen'));
    fireEvent.press(screen.getByText('Verwerfen'));

    expect(screen.getByText(/stehen bereits Termine/)).toBeTruthy();
    fireEvent.press(screen.getByText('Ja, Termine entfernen'));
    expect(mockEntfernen).toHaveBeenCalledWith('bestehend-1');
  });
});

describe('Kein Bedienweg ohne gewählte Endpunkte', () => {
  it('bietet einen Bedienweg zur Einrichtung an, statt eine leere Liste zu zeigen', () => {
    mockEinrichtung = { endpunkte: [], gruppenkennung: null };
    renderScreen();
    expect(screen.getByText('Noch kein Stundenplan')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Einrichtung öffnen'));
    expect(mockRouter.push).toHaveBeenCalledWith('/einrichtung');
  });
});

describe('Bestätigungsdialoge als Pop-up', () => {
  function offeneDialoge() {
    return screen.UNSAFE_queryAllByType(Modal).filter((m) => m.props.visible);
  }

  it('Rückfrage vor einer zerstörenden Aktion: die Abwahl eines Moduls mit Planeinträgen fragt im Pop-up statt unter der Modulzeile', () => {
    mockEntries = [offiziellerEintrag({ id: 'bestehend-1' })];
    renderScreen();

    fireEvent.press(screen.getByLabelText('Softwaretechnik 1'));
    const dialoge = offeneDialoge();
    expect(dialoge).toHaveLength(1);
    expect(within(dialoge[0]!).getByText(/stehen bereits Termine/)).toBeTruthy();
  });

  it('Auslösender Bedienweg während der Rückfrage: Zurück-Taste bricht die Abwahl ab, das Modul bleibt angekreuzt', () => {
    mockEntries = [offiziellerEintrag({ id: 'bestehend-1' })];
    renderScreen();

    fireEvent.press(screen.getByLabelText('Softwaretechnik 1'));
    act(() => offeneDialoge()[0]!.props.onRequestClose());

    expect(offeneDialoge()).toHaveLength(0);
    expect(mockEntfernen).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Softwaretechnik 1').props.accessibilityState.checked).toBe(true);
  });

  it('Verwerfen der Modulauswahl: beide Stufen fragen im Pop-up; Zurück auf der zweiten Stufe behält die Termine', () => {
    mockEntries = [offiziellerEintrag({ id: 'bestehend-1' })];
    renderScreen();

    fireEvent.press(screen.getByLabelText('Auswahl verwerfen'));
    expect(within(offeneDialoge()[0]!).getByText('Verwerfen')).toBeTruthy();
    fireEvent.press(screen.getByText('Verwerfen'));

    const zweiteStufe = offeneDialoge()[0]!;
    expect(within(zweiteStufe).getByText(/stehen bereits Termine/)).toBeTruthy();
    act(() => zweiteStufe.props.onRequestClose());

    expect(offeneDialoge()).toHaveLength(0);
    expect(mockEntfernen).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Softwaretechnik 1').props.accessibilityState.checked).toBe(false);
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
  it('Modulauswahl ohne Endpunktliste: zeigt die nicht erreichbare Quelle mit Wiederholen statt „keine Treffer"', () => {
    mockStudiengaenge = [];
    mockStudiengaengeZustand = ausgefallen();
    mockTermineQuery = { ...mockTermineQuery, termine: [], perEndpunkt: [] };
    renderScreen();
    expect(screen.getByText('Der Stundenplan-Dienst der Hochschule ist gerade nicht erreichbar.')).toBeTruthy();
    expect(screen.queryByText('Keine Treffer')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(mockStudiengaengeZustand.refetch).toHaveBeenCalled();
  });
});

describe('Einrichtung des Stundenplans nur nach Anmeldung', () => {
  it('zeigt die Modulauswahl ohne Anmeldung nicht und meldet keinen Weiter- oder Verwerfen-Weg an', () => {
    mockBerechtigt = false;
    renderScreen();

    expect(screen.getByText(/nur für FB4-Angehörige/)).toBeTruthy();
    expect(screen.queryByLabelText('Softwaretechnik 1')).toBeNull();
    expect(screen.queryByLabelText('Auswahl verwerfen')).toBeNull();
    expect(weiterAktion()).toBeNull();
  });
});

describe('Letzter Stand des Lehrangebots bei Ausfall', () => {
  it('nennt in der Modulauswahl das Alter nicht auffrischbarer Termine', () => {
    mockTermineQuery = { ...mockTermineQuery, veraltetSeit: Date.now() - 2 * 86_400_000 };
    renderScreen();
    expect(screen.getByText(/du siehst den zuletzt geladenen Stand \(Stand /)).toBeTruthy();
    expect(screen.getByLabelText('Softwaretechnik 1')).toBeTruthy();
  });
});
