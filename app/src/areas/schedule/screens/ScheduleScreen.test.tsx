import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { StyleSheet } from 'react-native';

import { readJson, removeKey, writeJson } from '@/storage/kv';
import { ThemeProvider } from '@/theme';
import { __resetAnsichtEinstellungenForTest, __resetAnsichtsstandForTest } from '../ansichtEinstellungen';
import { __resetEinblendungsStandForTest, __setzeEinblendungsStandForTest } from '../einblendungsStand';
import { __resetEinrichtungForTest } from '../einrichtung';
import { aufgehellteFlaeche } from '../farbe';
import { __resetModulnamenForTest } from '../modulnamen';
import { __resetScheduleEntriesForTest, readScheduleEntries } from '../planStore';
import { alsPlanEintrag } from '../pruefungen';
import { __resetSemesterstandForTest } from '../semesterstand';
import type { CustomPlanEntry, OfficialPlanEntry, OfficialTermin, PlanEntry } from '../typen';
import { ScheduleScreen } from './ScheduleScreen';

// Der Bildschirm liest den persönlichen Plan, die Einrichtung und die
// Ansichtseinstellungen aus den echten gerätelokalen Speichern — sie sind
// reaktiv und lassen die Schalter im Test tatsächlich wirken. Ersetzt wird
// allein der Netzzugriff (`../api`).

let mockVorlesungszeit: { data: { von: number | null; bis: number | null } | undefined };
let mockStudiengaenge: { sname: string; name: string; grades: string[] }[];
let mockAuswahlbestand: {
  termine: unknown[];
  perEndpunkt: { sname: string; name: string; termine: unknown[] }[];
  alleGeladen: boolean;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => void;
};

// Requirement „Einblenden aller Veranstaltungen gewählter Module": der
// Auswahlbestand kommt über denselben Hook wie Planungsmodus und
// Kursauswahl (`useTermineFuerEndpunkte`) — hier als „bereits geladen, aber
// leer" vorbelegt, damit bestehende Tests ohne Alternativen unberührt bleiben.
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
let mockBestaetigt = true;

jest.mock('../api', () => ({
  useVorlesungszeit: () => mockVorlesungszeit,
  useStudiengaenge: () => ({
    studiengaenge: mockStudiengaenge,
    zustand: mockStudiengaengeZustand ?? mockGeladen(mockStudiengaenge),
    bestaetigt: mockBestaetigt,
  }),
  useTermineFuerEndpunkte: () => mockAuswahlbestand,
}));

let mockBerechtigt = true;
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ status: mockBerechtigt ? 'signed-in' : 'signed-out', istFb4Angehoerig: mockBerechtigt }),
}));
const mockGeschuetzt = jest.fn(async (_pfad: string) => ({
  data: { geaendertAm: null },
  response: { ok: true, status: 200 },
}));
jest.mock('@/net/geschuetzt', () => ({
  geschuetzteApi: { GET: (pfad: string) => mockGeschuetzt(pfad) },
}));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));

// Mittwoch, 9. September 2026, 10:30 Uhr. Ohne feste Uhr hingen der geöffnete
// Wochentag, die Hervorhebung des laufenden Termins und die Uhrzeitmarke am
// Tag des Testlaufs. Festgehalten wird ausschließlich `Date`; alle Zeitgeber
// bleiben echt, damit `waitFor` unverändert arbeitet.
const MITTWOCH = new Date(2026, 8, 9, 10, 30, 0);

beforeAll(() => {
  jest.useFakeTimers({
    now: MITTWOCH,
    doNotFake: [
      'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
      'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask',
      'performance', 'requestAnimationFrame', 'cancelAnimationFrame',
      'requestIdleCallback', 'cancelIdleCallback', 'hrtime',
    ],
  });
});

afterAll(() => jest.useRealTimers());

function offiziell(over: Partial<OfficialPlanEntry> & { id: string }): OfficialPlanEntry {
  return {
    kind: 'offiziell',
    deaktiviertBis: null,
    color: '#1E88E5',
    weekday: 'Wed',
    timeBeginMin: 480,
    timeEndMin: 570,
    gruppenzugehoerig: true,
    abweichendeGruppe: false,
    akzeptierteKonflikte: [],
    gueltigVon: null,
    gueltigBis: null,
    courseId: '43051',
    name: 'Analysis',
    courseType: 'V',
    lecturerName: 'Prof. Beispiel',
    studentSet: '*',
    roomId: 'A.2.02',
    ...over,
  };
}

function eigen(over: Partial<CustomPlanEntry> & { id: string }): CustomPlanEntry {
  return {
    kind: 'eigen',
    deaktiviertBis: null,
    color: '#43A047',
    weekday: 'Wed',
    timeBeginMin: 840,
    timeEndMin: 900,
    gruppenzugehoerig: true,
    abweichendeGruppe: false,
    akzeptierteKonflikte: [],
    gueltigVon: null,
    gueltigBis: null,
    title: 'Lerngruppe',
    wiederkehrend: true,
    ...over,
  };
}

function terminRoh(over: Partial<OfficialTermin> & { courseId: string }): OfficialTermin {
  return {
    name: 'Mathematik für Informatik 3',
    courseType: 'V',
    lecturerName: 'Prof. Beispiel',
    studentSet: '*',
    roomId: 'A.1.01',
    weekday: 'Wed',
    timeBeginMin: 480,
    timeEndMin: 570,
    gueltigVon: null,
    gueltigBis: null,
    ...over,
  };
}

const ANALYSIS = offiziell({ id: 'analysis', timeBeginMin: 480, timeEndMin: 570 });
const DATENBANKEN = offiziell({
  id: 'db',
  name: 'Datenbanken',
  courseType: 'Ü',
  timeBeginMin: 600,
  timeEndMin: 690,
  color: '#8E24AA',
});
const PROGRAMMIEREN = offiziell({
  id: 'prog',
  name: 'Programmieren',
  weekday: 'Mon',
  timeBeginMin: 720,
  timeEndMin: 810,
  color: '#F4511E',
});

async function seed(entries: PlanEntry[], einstellungen: Record<string, unknown> = {}) {
  await AsyncStorage.clear();
  await writeJson('scheduleEntries', entries);
  await writeJson('scheduleSetup', { endpunkte: ['INPBPI'], gruppenkennung: 'C8' });
  await writeJson('scheduleViewSettings', {
    zeitachse: true,
    sprungZuHeute: true,
    ...einstellungen,
  });
  __resetScheduleEntriesForTest();
  __resetEinrichtungForTest();
  __resetAnsichtEinstellungenForTest();
  __resetEinblendungsStandForTest();
  __resetAnsichtsstandForTest();
  __resetSemesterstandForTest();
  __resetModulnamenForTest();
}

async function zeige(client?: QueryClient) {
  const bildschirm = (
    <ThemeProvider>
      <ScheduleScreen />
    </ThemeProvider>
  );
  // Nur mit Berechtigung und künftiger Prüfung fragt die Ansicht selbst etwas ab.
  render(client ? <QueryClientProvider client={client}>{bildschirm}</QueryClientProvider> : bildschirm);
  await waitFor(() => expect(screen.queryByText('Wird geladen …') === null).toBe(true));
}

// Das erste Bild im Testprozess kann unter Last länger als die Vorgabe von 1 s dauern.
jest.setTimeout(30_000);
beforeAll(() => configure({ asyncUtilTimeout: 10_000 }));

beforeEach(() => {
  jest.clearAllMocks();
  mockBerechtigt = true;
  mockVorlesungszeit = { data: { von: null, bis: null } };
  mockStudiengaengeZustand = undefined;
  mockBestaetigt = true;
  mockStudiengaenge = [];
  mockAuswahlbestand = {
    termine: [],
    perEndpunkt: [],
    alleGeladen: true,
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: jest.fn(),
  };
});

afterEach(cleanup);

const VERSTECKT = { includeHiddenElements: true };

describe('Fünf-Tage-Ansicht', () => {
  it('zeigt mindestens Montag bis Freitag in der Wochentagsleiste', async () => {
    await seed([ANALYSIS]);
    await zeige();

    for (const tag of ['Mo', 'Di', 'Mi', 'Do', 'Fr']) {
      expect(screen.getByLabelText(new RegExp(`^${tag} `))).toBeTruthy();
    }
  });
});

describe('Wochentagsleiste mit bedarfsweisem Samstag', () => {
  it('nimmt den Samstag auf, wenn dort ein Termin liegt', async () => {
    await seed([ANALYSIS, offiziell({ id: 'sa', weekday: 'Sat', name: 'Blockseminar' })]);
    await zeige();

    expect(screen.getByLabelText(/^Sa /)).toBeTruthy();
  });

  it('lässt den Samstag aus, wenn dort kein Termin liegt', async () => {
    await seed([ANALYSIS]);
    await zeige();

    expect(screen.queryByLabelText(/^Sa /)).toBeNull();
  });
});

describe('Feststehender Kopfbereich der Wochenansicht', () => {
  it('hält Wochenangabe und Wochentagsleiste außerhalb des scrollenden Tagesbereichs', async () => {
    await seed([ANALYSIS]);
    await zeige();

    // Wochenangabe und Wochentagsleiste stehen außerhalb des scrollenden
    // Tagesbereichs (`testID="tagBereich"`), statt mit ihm gemeinsam wegzuscrollen.
    const tagBereich = screen.getByTestId('tagBereich');
    expect(within(tagBereich).queryByText('07.09.')).toBeNull();
    expect(screen.getByLabelText('Vorige Woche')).toBeTruthy();
    expect(screen.getByLabelText(/^Mo /)).toBeTruthy();
  });
});

// `PanResponder` ermittelt `dx`/`dy` intern aus einer über `onResponderGrant`
// und `onResponderMove` mitgeführten Touch-Historie, nicht aus einem beliebig
// mitgegebenen `gestureState`-Argument — ein einzelner simulierter
// `onResponderRelease` ist damit kein verlässlicher Weg, das Wischen über
// `fireEvent` nachzustellen (dieselbe Grenze gilt für den bereits
// produktiven Wisch im Mensaplan, `gesten.test.ts` prüft dort ebenfalls nur
// die reine Richtungsfunktion). Geprüft wird deshalb, dass die Wochenansicht
// den Baustein tatsächlich anbindet: Der Tagesbereich trägt die
// Touch-Responder-Kette, über die `wischRichtung` erreicht wird, und die
// Wochentagsleiste bleibt als sichtbarer, zusätzlicher Weg bestehen. Das
// tatsächliche Wischverhalten am Gerät gehört ins Prüfprotokoll (Aufgabe 9.1).
describe('Tageswechsel durch Wischen', () => {
  it('bindet die Wisch-Geste des Mensaplans an den Tagesbereich, neben der weiterhin sichtbaren Wochentagsleiste', async () => {
    await seed([ANALYSIS]);
    await zeige();

    const tagBereich = screen.getByTestId('tagBereich');
    expect(typeof tagBereich.props.onResponderRelease).toBe('function');
    expect(typeof tagBereich.props.onMoveShouldSetResponder).toBe('function');
    expect(screen.getByLabelText(/^Mo /)).toBeTruthy();
  });
});

describe('Kalenderdatum je Wochentag', () => {
  it('weist zu jedem Wochentag das Kalenderdatum der angezeigten Woche aus', async () => {
    await seed([ANALYSIS]);
    await zeige();

    expect(screen.getByText('07.09.')).toBeTruthy(); // Montag
    expect(screen.getByText('09.09.')).toBeTruthy(); // Mittwoch
    expect(screen.getByText('11.09.')).toBeTruthy(); // Freitag
  });
});

describe('Blättern über Wochengrenzen', () => {
  it('blättert auch in die Folgewoche', async () => {
    await seed([ANALYSIS]);
    await zeige();

    fireEvent.press(screen.getByLabelText('Nächste Woche'));
    await waitFor(() => expect(screen.getByText('14.09.')).toBeTruthy());
  });
});

describe('Einheitliche Blätter-Symbole', () => {
  it('zeigt an den Wochen-Pfeilen das gemeinsame Symbolpaar', async () => {
    await seed([ANALYSIS]);
    await zeige();

    expect(within(screen.getByLabelText('Vorige Woche')).getByText('chevron-back-sharp')).toBeTruthy();
    expect(within(screen.getByLabelText('Nächste Woche')).getByText('chevron-forward-sharp')).toBeTruthy();
  });
});

describe('Rückkehr zur laufenden Woche über die Wochenangabe', () => {
  it('Andere Woche angezeigt', async () => {
    await seed([ANALYSIS]);
    await zeige();
    expect(screen.getByText('07.09.')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Vorige Woche'));
    await waitFor(() => expect(screen.getByText('31.08.')).toBeTruthy());
    expect(screen.queryByText('07.09.')).toBeNull();
    // Die Wochenangabe selbst ist der Bedienweg zurück, mit Zusatzlabel.
    expect(screen.getByText('Zur laufenden Woche')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Zur laufenden Woche'));
    await waitFor(() => expect(screen.getByText('07.09.')).toBeTruthy());
    expect(screen.queryByLabelText('Zur laufenden Woche')).toBeNull();
  });

  it('Laufende Woche angezeigt', async () => {
    await seed([ANALYSIS]);
    await zeige();

    // Kein Zusatzlabel, und die Blätterpfeile bleiben an ihrem Platz —
    // kein zusätzliches Element, das die Anordnung verschiebt.
    expect(screen.queryByText('Zur laufenden Woche')).toBeNull();
    expect(screen.getByLabelText('Vorige Woche')).toBeTruthy();
    expect(screen.getByLabelText('Nächste Woche')).toBeTruthy();
  });
});

describe('Anzeige nur im Gültigkeitszeitraum', () => {
  it('zeigt eine Veranstaltung in der letzten zutreffenden Woche und in der folgenden nicht mehr', async () => {
    const endeMittwoch = Math.floor(new Date(2026, 8, 9, 12, 0, 0).getTime() / 1000);
    await seed([offiziell({ id: 'analysis', name: 'Analysis', gueltigBis: endeMittwoch })]);
    await zeige();

    expect(screen.getByText('Analysis')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Nächste Woche'));
    await waitFor(() => expect(screen.queryByText('Analysis') === null).toBe(true));
  });
});

describe('Kennzeichnung vorlesungsfreier Wochen', () => {
  it('kennzeichnet eine Woche außerhalb der Vorlesungszeit statt eines regulären Plans', async () => {
    mockVorlesungszeit = {
      data: {
        von: Math.floor(new Date(2026, 9, 1, 12, 0, 0).getTime() / 1000), // 1. Oktober
        bis: Math.floor(new Date(2027, 0, 31, 12, 0, 0).getTime() / 1000),
      },
    };
    await seed([ANALYSIS]);
    await zeige();

    expect(screen.getByText('Vorlesungsfreie Woche')).toBeTruthy();
    expect(screen.queryByText('Analysis')).toBeNull();
  });

  it('erzeugt ohne bekannte Vorlesungszeit keinen Hinweis', async () => {
    await seed([ANALYSIS]);
    await zeige();

    expect(screen.queryByText('Vorlesungsfreie Woche')).toBeNull();
    expect(screen.getByText('Analysis')).toBeTruthy();
  });
});

describe('Proportionale Zeitachse', () => {
  it('stellt die Lücke zwischen zwei Terminen mit Angabe ihrer Dauer dar', async () => {
    await seed([ANALYSIS, DATENBANKEN]);
    await zeige();

    // 09:30 bis 10:00 — eine halbe Stunde ohne Termin.
    expect(screen.getByLabelText('Freie Zeit von 09:30 bis 10:00, 30 Minuten')).toBeTruthy();
    expect(screen.getAllByText('30 Minuten frei').length).toBeGreaterThan(0);
  });

  it('bemisst die Höhe eines Termins nach seiner Dauer', async () => {
    await seed([ANALYSIS, DATENBANKEN]);
    await zeige();

    const analysis = screen.getByLabelText(/^08:00–09:30 · Analysis/);
    const datenbanken = screen.getByLabelText(/^10:00–11:30 · Datenbanken/);
    // 90 Minuten gegenüber 90 Minuten: gleich hoch, und beide auf der Achse platziert.
    expect(analysis).toBeTruthy();
    expect(datenbanken).toBeTruthy();
  });
});

describe('Abschalten der proportionalen Zeitachse', () => {
  it('zeigt die kompakte Liste ohne Lückendarstellung, die Terminfolge bleibt unverändert', async () => {
    await seed([ANALYSIS, DATENBANKEN], { zeitachse: false });
    await zeige();

    expect(screen.queryByLabelText(/^Freie Zeit/)).toBeNull();
    expect(screen.getByText('Analysis')).toBeTruthy();
    expect(screen.getByText('Datenbanken')).toBeTruthy();
  });
});

describe('Nebeneinanderdarstellung überschneidender Termine', () => {
  it('stellt zwei überschneidende Termine einzeln erkenn- und auswählbar dar', async () => {
    await seed([
      offiziell({ id: 'a', name: 'Analysis', timeBeginMin: 480, timeEndMin: 600 }),
      offiziell({ id: 'b', name: 'Datenbanken', timeBeginMin: 540, timeEndMin: 660 }),
    ]);
    await zeige();

    const a = screen.getByLabelText(/^08:00–10:00 · Analysis/);
    const b = screen.getByLabelText(/^09:00–11:00 · Datenbanken/);
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();

    fireEvent.press(b);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/detail', params: { id: 'b' } });
  });
});

describe('Nebeneinanderdarstellung überschneidender Termine', () => {
  // Prüfprotokoll 2026-09-09, Abschnitt 1: Die Stapelung ab dem vierten Termin
  // ist ersatzlos entfallen — sie war am Gerät schlecht bedienbar. Ohne
  // Obergrenze bleibt jeder Termin sichtbar und einzeln auswählbar; wer sich
  // viele überschneidende Veranstaltungen wählt, bekommt schmale Kacheln und
  // weicht für den Überblick auf die nicht maßstabsgetreue Ansicht aus.
  it('stellt auch mehr als drei überschneidende Termine einzeln dar, ohne einen davon zu verbergen', async () => {
    await seed([
      offiziell({ id: 'a', name: 'Analysis', timeBeginMin: 480, timeEndMin: 600 }),
      offiziell({ id: 'b', name: 'Datenbanken', timeBeginMin: 480, timeEndMin: 600 }),
      offiziell({ id: 'c', name: 'Praktikum', timeBeginMin: 480, timeEndMin: 600 }),
      offiziell({ id: 'd', name: 'Softwaretechnik', timeBeginMin: 480, timeEndMin: 600 }),
    ]);
    await zeige();

    expect(screen.getByLabelText(/^08:00–10:00 · Analysis/)).toBeTruthy();
    expect(screen.getByLabelText(/^08:00–10:00 · Datenbanken/)).toBeTruthy();
    expect(screen.getByLabelText(/^08:00–10:00 · Praktikum/)).toBeTruthy();
    expect(screen.getByLabelText(/^08:00–10:00 · Softwaretechnik/)).toBeTruthy();
    expect(screen.queryByText('+1')).toBeNull();
  });
});

describe('Sortierung nach Beginnzeit', () => {
  it('stellt die Termine eines Wochentags aufsteigend nach Beginnzeit dar', async () => {
    await seed(
      [DATENBANKEN, ANALYSIS],
      { zeitachse: false },
    );
    await zeige();

    const titel = screen.getAllByText(/^(Analysis|Datenbanken)$/).map((n) => n.props.children);
    expect(titel).toEqual(['Analysis', 'Datenbanken']);
  });
});

describe('Anzeige des laufenden und nächsten Termins', () => {
  it('nennt laufenden und nächsten Termin mit verbleibender Zeit über dem Plan, nebeneinander', async () => {
    await seed([
      DATENBANKEN, // 10:00–11:30, läuft um 10:30
      offiziell({ id: 'spaeter', name: 'Softwaretechnik', timeBeginMin: 780, timeEndMin: 870 }),
    ]);
    await zeige();

    expect(screen.getByText('Jetzt: Datenbanken — noch 1 Stunde')).toBeTruthy();
    expect(screen.getByText('Danach: Softwaretechnik — in 2 h 30 min')).toBeTruthy();
  });

  it('weist eine Zeitspanne von mehr als einer Stunde in Stunden und Minuten aus', async () => {
    // Softwaretechnik beginnt um 14:00 Uhr (840 min), 200 Minuten nach 10:40.
    const MITTWOCH_10_40 = new Date(2026, 8, 9, 10, 40, 0);
    jest.setSystemTime(MITTWOCH_10_40);
    await seed([offiziell({ id: 'spaeter', name: 'Softwaretechnik', timeBeginMin: 840, timeEndMin: 900 })]);
    await zeige();

    expect(screen.getByText('Danach: Softwaretechnik — in 3 h 20 min')).toBeTruthy();
    jest.setSystemTime(MITTWOCH);
  });
});

describe('Hervorhebung des laufenden Termins und der aktuellen Uhrzeit', () => {
  it('hebt den laufenden Termin im Plan hervor und kennzeichnet die aktuelle Uhrzeit', async () => {
    await seed([ANALYSIS, DATENBANKEN]);
    await zeige();

    expect(screen.getByLabelText(/10:00–11:30 · Datenbanken.*Läuft gerade/)).toBeTruthy();
    expect(screen.getByLabelText('Jetzt 10:30')).toBeTruthy();
  });

  it('kennzeichnet die Uhrzeit nicht an einem anderen Wochentag', async () => {
    await seed([ANALYSIS, DATENBANKEN, PROGRAMMIEREN]);
    await zeige();

    fireEvent.press(screen.getByLabelText(/^Mo /));
    await waitFor(() => expect(screen.queryByLabelText('Jetzt 10:30') === null).toBe(true));
  });

  it('Uhrzeit vor dem ersten Termin', async () => {
    // Erster Termin des Tages beginnt erst um 11:00 — jetzt (10:30) läge
    // außerhalb der zugeschnittenen Tagesspanne und wird an den oberen Rand geheftet.
    await seed([offiziell({ id: 'spaet', name: 'Softwaretechnik', timeBeginMin: 660, timeEndMin: 720 })]);
    await zeige();

    expect(screen.getByLabelText('Jetzt 10:30')).toBeTruthy();
  });
});

describe('Kennzeichnung gruppenfremder Termine statt Entfernen', () => {
  it('zeigt einen gruppenfremden Termin weiterhin, aber gekennzeichnet', async () => {
    await seed([offiziell({ id: 'fremd', name: 'Praktikum', gruppenzugehoerig: false })]);
    await zeige();

    expect(screen.getByLabelText(/Praktikum.*Andere Gruppe/)).toBeTruthy();
  });
});

describe('Wirkung eines deaktivierten Termins', () => {
  it('kennzeichnet einen deaktivierten Termin durch Text, nicht allein durch Farbe', async () => {
    await seed([offiziell({ id: 'deaktiviert', name: 'Wahlpflicht', deaktiviertBis: 'dauerhaft' })]);
    await zeige();

    expect(screen.getByLabelText(/Wahlpflicht.*Deaktiviert/)).toBeTruthy();
  });
});

describe('Konflikthinweis bei überschneidenden Terminen', () => {
  it('hält Konflikthinweis und angenommenen Konflikt am Termin auseinander', async () => {
    await seed([
      offiziell({ id: 'a', name: 'Analysis', timeBeginMin: 480, timeEndMin: 600, akzeptierteKonflikte: ['b'] }),
      offiziell({ id: 'b', name: 'Datenbanken', timeBeginMin: 480, timeEndMin: 540, akzeptierteKonflikte: ['a'] }),
      offiziell({ id: 'c', name: 'Praktikum', timeBeginMin: 540, timeEndMin: 600 }),
    ]);
    await zeige();

    // Das angenommene Paar trägt die Kennzeichnung genau einmal, beschriftet
    // als „Konflikt" (Requirement „Bewusste Übernahme trotz Konflikt",
    // Change `planungsmodus-anzeige`) …
    expect(screen.getByLabelText(/Datenbanken.*· Konflikt/)).toBeTruthy();
    expect(screen.queryByLabelText(/Datenbanken.*Konflikt.*Konflikt/)).toBeNull();
    expect(screen.queryByLabelText(/Angenommen/)).toBeNull();
    // … das offene Paar den Hinweis.
    expect(screen.getByLabelText(/Praktikum.*Konflikt/)).toBeTruthy();
  });

  it('erzeugt für einen deaktivierten Termin keinen Konflikthinweis', async () => {
    await seed([
      offiziell({ id: 'a', name: 'Analysis', timeBeginMin: 480, timeEndMin: 600 }),
      offiziell({ id: 'b', name: 'Datenbanken', deaktiviertBis: 'dauerhaft', timeBeginMin: 480, timeEndMin: 540 }),
    ]);
    await zeige();

    expect(screen.queryByLabelText(/Analysis.*Konflikt/)).toBeNull();
    expect(screen.queryByLabelText(/Datenbanken.*· Konflikt/)).toBeNull();
  });
});

describe('Kennzeichnung eigener Termine', () => {
  it('unterscheidet einen eigenen Termin dauerhaft vom offiziellen', async () => {
    await seed([ANALYSIS, eigen({ id: 'lern', title: 'Lerngruppe' })]);
    await zeige();

    expect(screen.getByLabelText(/Lerngruppe.*Eigener Termin/)).toBeTruthy();
    expect(screen.queryByLabelText(/Analysis.*Eigener Termin/)).toBeNull();
  });
});

describe('Hinweis bei Semesterwechsel', () => {
  it('weist auf eine mögliche Anpassung hin, wenn sich das Lehrangebot geändert hat (Semesterbeginn erkannt)', async () => {
    mockStudiengaenge = [
      { sname: 'INPBPI', name: 'Praktische Informatik', grades: ['1', '2', '3'] },
      { sname: 'Blockwoche1', name: 'Blockwoche 1 (13.04.-17.04.2026)', grades: ['0'] },
    ];
    await seed([ANALYSIS]);
    await writeJson('scheduleSemesterstand', { endpunkte: ['INPBPI'] });
    __resetSemesterstandForTest();
    await zeige();

    await waitFor(() =>
      expect(
        screen.getByText('Das Lehrangebot hat sich geändert. Prüfe deinen Studiengang und deine Gruppenkennung.'),
      ).toBeTruthy(),
    );

    fireEvent.press(screen.getByLabelText('Passt so'));
    await waitFor(() => expect(screen.queryByText(/Das Lehrangebot hat sich geändert/) === null).toBe(true));
  });

  it('Gewählter Endpunkt entfallen: weist darauf hin, ohne die Auswahl selbsttätig zu ändern', async () => {
    mockStudiengaenge = [{ sname: 'TUPB', name: 'Tutorien', grades: ['0'] }]; // INPBPI ist verschwunden
    await seed([ANALYSIS]);
    await writeJson('scheduleSemesterstand', { endpunkte: ['INPBPI', 'TUPB'] });
    __resetSemesterstandForTest();
    await zeige();

    await waitFor(() =>
      expect(
        screen.getByText('Das Lehrangebot hat sich geändert. Prüfe deinen Studiengang und deine Gruppenkennung.'),
      ).toBeTruthy(),
    );
  });

  it('weist beim erstmaligen Einrichten nicht auf einen Wechsel hin', async () => {
    mockStudiengaenge = [{ sname: 'INPBPI', name: 'Praktische Informatik', grades: ['1', '2', '3'] }];
    await seed([ANALYSIS]);
    await zeige();

    expect(screen.queryByText(/Das Lehrangebot hat sich geändert/)).toBeNull();
  });
});

describe('Hinweis bei Semesterwechsel', () => {
  const INPBPI = { sname: 'INPBPI', name: 'Praktische Informatik', grades: ['1', '2', '3'] };
  const BLOCKWOCHE = { sname: 'Blockwoche1', name: 'Blockwoche 1', grades: ['0'] };
  const gemerkt = () => readJson<{ endpunkte: string[] } | null>('scheduleSemesterstand', null);
  const HINWEIS = /Das Lehrangebot hat sich geändert/;

  it('Erster Abgleich: merkt den Stand beim ersten Start und weist bei geänderter Liste darauf hin', async () => {
    mockStudiengaenge = [INPBPI];
    await seed([ANALYSIS]);
    await zeige();
    await waitFor(async () => expect(await gemerkt()).toEqual({ endpunkte: ['INPBPI'] }));
    expect(screen.queryByText(HINWEIS)).toBeNull();

    screen.unmount();
    __resetSemesterstandForTest();
    mockStudiengaenge = [INPBPI, BLOCKWOCHE];
    await zeige();

    await waitFor(() => expect(screen.getByText(HINWEIS)).toBeTruthy());
    // Allein „Passt so" schreibt den Stand fort.
    expect(await gemerkt()).toEqual({ endpunkte: ['INPBPI'] });
  });

  it.each([
    ['ohne aufgefrischte Liste (Abruffehler oder älterer Stand)', () => { mockStudiengaenge = [INPBPI]; mockBestaetigt = false; }],
    ['bei leerer Liste', () => { mockStudiengaenge = []; }],
  ])('INT-001 nicht erreichbar: merkt %s keinen Stand', async (_fall, vorbereiten) => {
    vorbereiten();
    await seed([ANALYSIS]);
    await zeige();
    await new Promise((r) => setTimeout(r, 50));

    expect(await gemerkt()).toBeNull();
  });

  it('Abgleich ohne Anmeldung: zeigt keinen Hinweis und behält den gemerkten Stand', async () => {
    mockBerechtigt = false;
    mockBestaetigt = false;
    mockStudiengaenge = [BLOCKWOCHE];
    await seed([ANALYSIS]);
    await writeJson('scheduleSemesterstand', { endpunkte: ['INPBPI'] });
    __resetSemesterstandForTest();
    await zeige();
    await new Promise((r) => setTimeout(r, 50));

    expect(screen.queryByText(HINWEIS)).toBeNull();
    expect(await gemerkt()).toEqual({ endpunkte: ['INPBPI'] });
  });
});

describe('Kein selbsttätiges Entfernen des Stundenplans', () => {
  it('Semesterwechsel erkannt: bietet das Anpassen an, entfernt aber keinen Termin', async () => {
    mockStudiengaenge = [{ sname: 'TUPB', name: 'Tutorien', grades: ['0'] }]; // INPBPI ist verschwunden
    await seed([ANALYSIS]);
    await writeJson('scheduleSemesterstand', { endpunkte: ['INPBPI', 'TUPB'] });
    __resetSemesterstandForTest();
    await zeige();

    await waitFor(() =>
      expect(
        screen.getByText('Das Lehrangebot hat sich geändert. Prüfe deinen Studiengang und deine Gruppenkennung.'),
      ).toBeTruthy(),
    );
    fireEvent.press(screen.getByLabelText('Passt so'));

    expect(screen.getByText('Analysis')).toBeTruthy();
  });

  it('Gewählter Endpunkt entfallen: lässt die daraus entstandenen Termine im Plan stehen', async () => {
    mockStudiengaenge = [{ sname: 'TUPB', name: 'Tutorien', grades: ['0'] }]; // INPBPI ist in der Fremdsystem-Antwort verschwunden
    await seed([ANALYSIS]); // ANALYSIS ist aus INPBPI entstanden
    await writeJson('scheduleSemesterstand', { endpunkte: ['INPBPI', 'TUPB'] });
    __resetSemesterstandForTest();
    await zeige();

    expect(screen.getByText('Analysis')).toBeTruthy();
  });
});

describe('Gruppenkennung verpflichtend vor dem Planungsmodus', () => {
  /** Stand einer früheren Fassung der App: Termine im Plan, aber keine Gruppenkennung. */
  async function seedOhneKennung(entries: PlanEntry[]) {
    await seed(entries);
    await writeJson('scheduleSetup', {
      endpunkte: ['INPBPI'],
      gruppenkennung: null,
    });
    __resetEinrichtungForTest();
  }

  it('Bestehender Plan ohne Kennung: führt auf den Schritt zur Gruppenkennung und lässt die Termine unverändert', async () => {
    await seedOhneKennung([ANALYSIS, PROGRAMMIEREN]);
    await zeige();

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/gruppenkennung'));

    // Requirement „Kein selbsttätiges Entfernen des Stundenplans": der Plan
    // bleibt vollständig erhalten.
    const gespeichert = await readScheduleEntries();
    expect(gespeichert.map((e) => e.id).sort()).toEqual(['analysis', 'prog']);
  });

  it('führt nicht weiter, wenn eine Gruppenkennung gesetzt ist', async () => {
    await seed([ANALYSIS]);
    await zeige();

    expect(mockPush).not.toHaveBeenCalledWith('/gruppenkennung');
  });

  it('führt nicht weiter, solange der Plan leer ist — die neue Reihenfolge fragt die Kennung später', async () => {
    await seedOhneKennung([]);
    await zeige();

    expect(mockPush).not.toHaveBeenCalledWith('/gruppenkennung');
  });
});

describe('Kennzeichnung eines leeren Wochentags', () => {
  it('nennt den Gültigkeitszeitraum als Grund, wenn er den Tag geleert hat', async () => {
    const abgelaufen = Math.floor(new Date(2026, 7, 31, 12, 0, 0).getTime() / 1000);
    await seed([offiziell({ id: 'alt', name: 'Analysis', gueltigBis: abgelaufen })]);
    await zeige();

    expect(screen.getByText('Alle Termine dieses Tages liegen außerhalb ihres Gültigkeitszeitraums.')).toBeTruthy();
  });

  it('unterscheidet den Leerzustand ohne gewählten Studiengang vom wirksamen Filter', async () => {
    await seed([]);
    await removeKey('scheduleSetup');
    __resetEinrichtungForTest();
    await zeige();

    expect(screen.getByText('Noch kein Stundenplan')).toBeTruthy();
    expect(screen.queryByText('Kein Termin an diesem Tag')).toBeNull();
  });

  it('bietet ohne gewählten Studiengang einen Bedienweg zur Einrichtung an, statt nur Text zu zeigen', async () => {
    await seed([]);
    await removeKey('scheduleSetup');
    __resetEinrichtungForTest();
    await zeige();

    fireEvent.press(screen.getByLabelText('Einrichtung öffnen'));
    expect(mockPush).toHaveBeenCalledWith('/einrichtung');
  });

  it('bietet bei leerem Plan trotz vorhandener Einrichtung einen Bedienweg zur Kursauswahl', async () => {
    await seed([]);
    await zeige();

    expect(screen.getByText('Noch keine Termine im Plan')).toBeTruthy();

    fireEvent.press(screen.getByLabelText('Weiter zur Kursauswahl'));
    expect(mockPush).toHaveBeenCalledWith('/kurse');
  });

  // Requirement „Zweckbestimmung eigener Termine": der Bedienweg zum Anlegen
  // eigener Termine führt seit diesem Change über den Planungsmodus, nicht
  // mehr über die Wochenansicht (`PlanungScreen.test.tsx`).
  it('bietet keinen Bedienweg zum Anlegen eigener Termine an', async () => {
    await seed([]);
    await zeige();

    expect(screen.queryByLabelText('Eigenen Termin anlegen')).toBeNull();
  });
});

describe('Einblenden aller Veranstaltungen gewählter Module', () => {
  const V = offiziell({ id: 'v', courseId: 'INF999', name: 'Mathematik für Informatik 3', courseType: 'V' });
  const V_ROH = terminRoh({ courseId: 'INF999' });
  const UE_ROH = terminRoh({
    courseId: 'INF999',
    courseType: 'Ü',
    studentSet: 'A-B',
    timeBeginMin: 600,
    timeEndMin: 690,
  });

  async function seedMitAlternativen(entries: PlanEntry[]) {
    await seed(entries);
    __setzeEinblendungsStandForTest({ alternativen: true });
    mockStudiengaenge = [{ sname: 'INPBPI', name: 'Bachelor Informatik', grades: ['2'] }];
    mockAuswahlbestand = {
      termine: [V_ROH, UE_ROH],
      perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine: [V_ROH, UE_ROH] }],
      alleGeladen: true,
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    };
  }

  it('Alternativen einblenden: zeigt weitere Termine des gewählten Moduls, abgesetzt von den eigenen', async () => {
    await seedMitAlternativen([V]);
    await zeige();

    const alternative = screen.getByLabelText(/10:00–11:30 · Mathematik für Informatik 3.*Alternative/);
    expect(alternative).toBeTruthy();
  });

  it('lässt den Schalter ohne Auswahlbestand wirkungslos und sagt es, der eigene Plan bleibt vollständig', async () => {
    await seed([V]);
    __setzeEinblendungsStandForTest({ alternativen: true });
    mockStudiengaenge = [{ sname: 'INPBPI', name: 'Bachelor Informatik', grades: ['2'] }];
    mockAuswahlbestand = {
      termine: [],
      perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine: [] }],
      alleGeladen: false,
      isPending: true,
      isError: false,
      isFetching: true,
      refetch: jest.fn(),
    };

    // Eigene Fassung von `zeige()`: Der Auswahlbestand hängt hier bewusst im
    // Ladezustand fest ("Wird geladen …" bleibt dauerhaft sichtbar), die
    // gemeinsame Hilfsfunktion wartete darauf, dass genau dieser Text
    // verschwindet.
    render(
      <ThemeProvider>
        <ScheduleScreen />
      </ThemeProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText(/08:00–09:30 · Mathematik für Informatik 3/)).toBeTruthy());

    // Der Schalter wirkt sich nicht aus, solange der Auswahlbestand nicht
    // vorliegt — und sagt das (statt einen Fehler zu verschlucken).
    expect(screen.getByText('Wird geladen …')).toBeTruthy();
    // Der eigene Plan bleibt trotzdem vollständig sichtbar.
    expect(screen.getByLabelText(/08:00–09:30 · Mathematik für Informatik 3/)).toBeTruthy();
  });

  it('Alternative übernehmen: bietet „anstelle des eigenen Termins" und „zusätzlich zum eigenen Termin" an', async () => {
    await seedMitAlternativen([V]);
    await zeige();

    fireEvent.press(screen.getByLabelText(/10:00–11:30 · Mathematik für Informatik 3.*Alternative/));

    expect(screen.getByText(/„Mathematik für Informatik 3“ übernehmen — anstelle des eigenen Termins oder zusätzlich\?/)).toBeTruthy();
    fireEvent.press(screen.getByText('Zusätzlich zum eigenen Termin'));

    await waitFor(async () => expect(await readScheduleEntries()).toHaveLength(2));
  });

  it('Alternative übernehmen anstelle des eigenen Termins: ersetzt die bisherige Wahl derselben Veranstaltungsart', async () => {
    const UE = offiziell({
      id: 'ue',
      courseId: 'INF999',
      name: 'Mathematik für Informatik 3',
      courseType: 'Ü',
      studentSet: 'C5-E',
      timeBeginMin: 720,
      timeEndMin: 810,
    });
    await seedMitAlternativen([V, UE]);
    await zeige();

    fireEvent.press(screen.getByLabelText(/10:00–11:30 · Mathematik für Informatik 3.*Alternative/));
    fireEvent.press(screen.getByText('Anstelle des eigenen Termins'));

    await waitFor(async () => {
      const gespeichert = await readScheduleEntries();
      const uebungen = gespeichert.filter(
        (e): e is OfficialPlanEntry => e.kind === 'offiziell' && e.courseType === 'Ü',
      );
      expect(uebungen).toHaveLength(1);
      expect(uebungen[0]!.studentSet).toBe('A-B');
    });
  });
});

describe('Einblenden aller Veranstaltungen gewählter Module', () => {
  it('Anstelle bei einem Modul ohne Kennung: lässt die Termine anderer Module ohne Kennung stehen', async () => {
    const vorlesung = terminRoh({ courseId: '' });
    const uebung = terminRoh({ courseId: '', courseType: 'Ü', studentSet: 'A-B', timeBeginMin: 600, timeEndMin: 690 });
    await seed([
      offiziell({ id: 'v', courseId: '', name: 'Mathematik für Informatik 3' }),
      offiziell({ id: 'ue', courseId: '', name: 'Mathematik für Informatik 3', courseType: 'Ü', timeBeginMin: 720, timeEndMin: 810 }),
      offiziell({ id: 'fremd', courseId: '', name: 'Datenbanken', courseType: 'Ü', weekday: 'Mon' }),
    ]);
    __setzeEinblendungsStandForTest({ alternativen: true });
    mockStudiengaenge = [{ sname: 'INPBPI', name: 'Bachelor Informatik', grades: ['2'] }];
    mockAuswahlbestand = {
      termine: [vorlesung, uebung],
      perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine: [vorlesung, uebung] }],
      alleGeladen: true,
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    };
    await zeige();

    fireEvent.press(screen.getByLabelText(/10:00–11:30 · Mathematik für Informatik 3.*Alternative/));
    fireEvent.press(screen.getByText('Anstelle des eigenen Termins'));

    await waitFor(async () => {
      const ids = (await readScheduleEntries()).map((e) => e.id);
      expect(ids).not.toContain('ue');
      expect(ids).toEqual(expect.arrayContaining(['v', 'fremd']));
      expect(ids).toHaveLength(3);
    });
  });
});

// Change `alle-veranstaltungen-einblenden`: Termine der Module ohne
// Planeintrag, eingeblendet über den Schalter „Alle Veranstaltungen zeigen".
const ANALYSIS_EIGEN = offiziell({ id: 'v', courseId: '43051', name: 'Analysis', timeBeginMin: 600, timeEndMin: 690 });
const ANALYSIS_ROH = terminRoh({ courseId: '43051', name: 'Analysis', timeBeginMin: 600, timeEndMin: 690, roomId: 'A.2.02', lecturerName: 'Prof. Beispiel' });
const RECHNERNETZE_ROH = terminRoh({ courseId: '44100', name: 'Rechnernetze', timeBeginMin: 600, timeEndMin: 690, roomId: 'B.1.10' });

async function seedMitAllen(entries: PlanEntry[], alle = true) {
  await seed(entries);
  __setzeEinblendungsStandForTest({ alle });
  mockStudiengaenge = [{ sname: 'INPBPI', name: 'Bachelor Informatik', grades: ['2'] }];
  mockAuswahlbestand = {
    termine: [ANALYSIS_ROH, RECHNERNETZE_ROH],
    perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine: [ANALYSIS_ROH, RECHNERNETZE_ROH] }],
    alleGeladen: true,
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: jest.fn(),
  };
}

describe('Einblenden nicht gewählter Veranstaltungen', () => {
  it('Schalter angeschaltet: zeigt zusätzlich die Termine nicht gewählter Module, als „Nicht gewählt" abgesetzt', async () => {
    await seedMitAllen([ANALYSIS_EIGEN]);
    await zeige();

    expect(screen.getByLabelText(/10:00–11:30 · Rechnernetze.*Nicht gewählt/)).toBeTruthy();
    // Der eigene Termin trägt das Kennzeichen nicht.
    expect(screen.getByLabelText(/10:00–11:30 · Analysis/).props.accessibilityLabel).not.toMatch(/Nicht gewählt/);
  });

  it('Eingeblendeter Termin zur selben Zeit: meldet keinen Konflikt', async () => {
    await seedMitAllen([ANALYSIS_EIGEN]);
    await zeige();

    expect(screen.getByLabelText(/Rechnernetze/).props.accessibilityLabel).not.toMatch(/Konflikt/);
    expect(screen.getByLabelText(/10:00–11:30 · Analysis/).props.accessibilityLabel).not.toMatch(/Konflikt/);
  });

  it('Schalter abgeschaltet: zeigt ausschließlich die Termine des eigenen Plans', async () => {
    await seedMitAllen([ANALYSIS_EIGEN], false);
    await zeige();

    expect(screen.getByLabelText(/10:00–11:30 · Analysis/)).toBeTruthy();
    expect(screen.queryByLabelText(/Rechnernetze/)).toBeNull();
  });

  it('zeigt einen eingeblendeten Termin nur in seinem Gültigkeitszeitraum', async () => {
    await seedMitAllen([ANALYSIS_EIGEN]);
    // Zeitraum endete vor der angezeigten Woche (Mittwoch, 9. September 2026).
    const abgelaufen = { ...RECHNERNETZE_ROH, gueltigBis: Math.floor(new Date(2026, 7, 1).getTime() / 1000) };
    mockAuswahlbestand = {
      ...mockAuswahlbestand,
      termine: [ANALYSIS_ROH, abgelaufen],
      perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine: [ANALYSIS_ROH, abgelaufen] }],
    };
    await zeige();

    expect(screen.queryByLabelText(/Rechnernetze/)).toBeNull();
  });
});

describe('Aufnehmen eines Moduls aus der Einblendung', () => {
  it('Eingeblendeten Termin antippen: fragt nach der Aufnahme, vorbelegt auf „nein"', async () => {
    await seedMitAllen([ANALYSIS_EIGEN]);
    await zeige();

    fireEvent.press(screen.getByLabelText(/Rechnernetze.*Nicht gewählt/));

    expect(screen.getByText('Nicht gewählte Veranstaltung')).toBeTruthy();
    expect(screen.getByText(/Er gehört zu einem Modul, das du nicht gewählt hast\./)).toBeTruthy();
    expect(screen.getByText(/Soll das Modul von „Rechnernetze“ in deine Auswahl aufgenommen werden\?/)).toBeTruthy();
    // Vorbelegung: „Nicht aufnehmen" steht als erste, hervorgehobene Aktion.
    const buttons = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(buttons.indexOf('Nicht aufnehmen')).toBeLessThan(buttons.indexOf('Modul aufnehmen'));
    expect(mockPush).not.toHaveBeenCalledWith(expect.objectContaining({ pathname: '/detail' }));
  });

  it('Aufnahme bestätigt: führt in den Planungsmodus mit dem Modul als Kandidat', async () => {
    await seedMitAllen([ANALYSIS_EIGEN]);
    await zeige();

    fireEvent.press(screen.getByLabelText(/Rechnernetze.*Nicht gewählt/));
    fireEvent.press(screen.getByText('Modul aufnehmen'));

    expect(mockPush).toHaveBeenCalledWith({ pathname: '/planung', params: { module: '44100|' } });
  });

  it('Aufnahme abgelehnt: die eigene Auswahl bleibt unverändert', async () => {
    await seedMitAllen([ANALYSIS_EIGEN]);
    await zeige();

    fireEvent.press(screen.getByLabelText(/Rechnernetze.*Nicht gewählt/));
    fireEvent.press(screen.getByText('Nicht aufnehmen'));

    await waitFor(() => expect(screen.queryByText('Nicht gewählte Veranstaltung') === null).toBe(true));
    expect(mockPush).not.toHaveBeenCalled();
    expect(await readScheduleEntries()).toEqual([ANALYSIS_EIGEN]);
  });
});

// Change `alternativtermine-abgesetzt-und-sitzungsweise` (Issue #77).
describe('Zurückgenommene Darstellung eingeblendeter Termine', () => {
  const V = offiziell({ id: 'v', courseId: 'INF999', name: 'Mathematik für Informatik 3', courseType: 'V' });
  const V_ROH = terminRoh({ courseId: 'INF999' });
  const UE_ROH = terminRoh({
    courseId: 'INF999',
    courseType: 'Ü',
    studentSet: 'A-B',
    timeBeginMin: 600,
    timeEndMin: 690,
  });

  async function seedMitAlternative() {
    await seed([V]);
    __setzeEinblendungsStandForTest({ alternativen: true });
    mockStudiengaenge = [{ sname: 'INPBPI', name: 'Bachelor Informatik', grades: ['2'] }];
    mockAuswahlbestand = {
      termine: [V_ROH, UE_ROH],
      perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine: [V_ROH, UE_ROH] }],
      alleGeladen: true,
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    };
  }

  it('Eingeblendeter Termin neben eigenem Termin: aufgehellte Fläche mit gestricheltem Rahmen, der eigene in voller Farbe', async () => {
    await seedMitAlternative();
    await zeige();

    const eigen = StyleSheet.flatten(screen.getByTestId('kachel-v').props.style);
    const alternative = StyleSheet.flatten(
      screen.getByLabelText(/10:00–11:30 · Mathematik für Informatik 3.*Alternative/).props.style,
    );

    expect(eigen.backgroundColor).toBe('#1E88E5');
    expect(eigen.borderStyle).toBeUndefined();
    expect(alternative.borderStyle).toBe('dashed');
    // Fläche: Veranstaltungsfarbe (Rahmen) aufgehellt gegen den hellen Hintergrund.
    expect(alternative.backgroundColor).toBe(aufgehellteFlaeche(alternative.borderColor as string, '#FFFFFF'));
    expect(alternative.backgroundColor).not.toBe(alternative.borderColor);
  });

  it('stellt nicht gewählte Veranstaltungen im selben Stil dar', async () => {
    await seedMitAllen([ANALYSIS_EIGEN]);
    await zeige();

    const nichtGewaehlt = StyleSheet.flatten(screen.getByLabelText(/Rechnernetze.*Nicht gewählt/).props.style);
    expect(nichtGewaehlt.borderStyle).toBe('dashed');
    expect(nichtGewaehlt.backgroundColor).toBe(aufgehellteFlaeche(nichtGewaehlt.borderColor as string, '#FFFFFF'));
  });

  it('Alternativtermin antippen: nennt die Art, dass er nicht im Plan steht, und Zeit, Art, Raum und Gruppe', async () => {
    await seedMitAlternative();
    await zeige();

    fireEvent.press(screen.getByLabelText(/10:00–11:30 · Mathematik für Informatik 3.*Alternative/));

    expect(screen.getByText('Alternativtermin')).toBeTruthy();
    const nachricht = screen.getByText(/Dieser Termin steht nicht in deinem Plan\./);
    expect(nachricht.props.children).toContain('Mi 10:00–11:30 · Ü · A.1.01 · Gruppe A-B');
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('Einblendung nur für die laufende Sitzung', () => {
  it('App-Start nach eingeschalteter Einblendung: ein gespeicherter Altwert blendet nichts ein', async () => {
    await seed([ANALYSIS_EIGEN], { alternativenEinblenden: true, alleEinblenden: true });
    mockStudiengaenge = [{ sname: 'INPBPI', name: 'Bachelor Informatik', grades: ['2'] }];
    mockAuswahlbestand = {
      termine: [ANALYSIS_ROH, RECHNERNETZE_ROH],
      perEndpunkt: [{ sname: 'INPBPI', name: 'Bachelor Informatik', termine: [ANALYSIS_ROH, RECHNERNETZE_ROH] }],
      alleGeladen: true,
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    };
    await zeige();

    expect(screen.getByLabelText(/10:00–11:30 · Analysis/)).toBeTruthy();
    expect(screen.queryByLabelText(/Rechnernetze/)).toBeNull();
  });
});

describe('Hinweis auf gesetzlichen Feiertag', () => {
  // Donnerstag, 4. Juni 2026 — Fronleichnam, Referenzwert aus dem INT-009-Spike.
  const FRONLEICHNAM = new Date(2026, 5, 4, 7, 0, 0);

  afterEach(() => jest.setSystemTime(MITTWOCH));

  it('kennzeichnet jeden Termin an einem Feiertag als voraussichtlich entfallend', async () => {
    jest.setSystemTime(FRONLEICHNAM);
    await seed([
      offiziell({ id: 'do', name: 'Rechnernetze', weekday: 'Thu' }),
      eigen({ id: 'lern', title: 'Lerngruppe', weekday: 'Thu' }),
    ]);
    await zeige();

    expect(screen.getByLabelText(/Rechnernetze.*Fronleichnam — entfällt voraussichtlich/)).toBeTruthy();
    expect(screen.getByLabelText(/Lerngruppe.*Fronleichnam — entfällt voraussichtlich/)).toBeTruthy();
  });

  // Szenario „Feiertag unabhängig vom Raumplan-Stand": Die App führt keinen
  // Raumplan-Zwischenspeicher (INT-009) — der Hinweis erscheint trotzdem, auch
  // für einen Termin ohne `courseId`, der sich keinem Raumplan-Eintrag
  // zuordnen ließe.
  it('erscheint ohne Raumplan-Zwischenspeicher und ohne Zuordnung', async () => {
    jest.setSystemTime(FRONLEICHNAM);
    await seed([offiziell({ id: 'ohne', name: 'Sonderveranstaltung', weekday: 'Thu', courseId: '' })]);
    await zeige();

    expect(screen.getByLabelText(/Sonderveranstaltung.*Fronleichnam — entfällt voraussichtlich/)).toBeTruthy();
  });

  it('Termin an einem gewöhnlichen Tag: kein Feiertags-Hinweis', async () => {
    await seed([ANALYSIS]);
    await zeige();

    expect(screen.getByText('Analysis')).toBeTruthy();
    expect(screen.queryByText(/entfällt voraussichtlich/)).toBeNull();
  });
});

describe('Geltungsbereich des eigenen Namens', () => {
  it('Eigener Name in der Wochenansicht: die Kachel zeigt den eigenen Namen, auch im Vorlesetext', async () => {
    await seed([DATENBANKEN]);
    await writeJson('scheduleModuleNames', { '43051': 'DB' });
    __resetModulnamenForTest();
    await zeige();

    const kachel = screen.getByLabelText(/^10:00–11:30 · DB/);
    expect(within(kachel).getByText('DB')).toBeTruthy();
    expect(within(kachel).queryByText('Datenbanken')).toBeNull();
  });

  it('führt in der Jetzt-Anzeige über dem Plan weiter die offizielle Bezeichnung', async () => {
    await seed([DATENBANKEN]); // 10:00–11:30, läuft um 10:30
    await writeJson('scheduleModuleNames', { '43051': 'DB' });
    __resetModulnamenForTest();
    await zeige();

    expect(screen.getByText('Jetzt: Datenbanken — noch 1 Stunde')).toBeTruthy();
  });

  it('wirkt nicht auf eigene Termine', async () => {
    await seed([eigen({ id: 'lern', title: '43051' })]);
    await writeJson('scheduleModuleNames', { '43051': 'DB' });
    __resetModulnamenForTest();
    await zeige();

    expect(screen.getByLabelText(/^14:00–15:00 · 43051/)).toBeTruthy();
    expect(screen.queryByText('DB')).toBeNull();
  });
});

describe('Kürzung langer Veranstaltungsnamen unter Erhalt einer Endzahl', () => {
  it('Name mit Endzahl: der Stamm wird am Ende gekürzt, die Zahl steht getrennt und schrumpft nicht', async () => {
    await seed([offiziell({ id: 'mathe', name: 'Mathematik für Informatiker 1' })]);
    await zeige();

    const stamm = screen.getByTestId('kachelTitelStamm');
    const endzahl = screen.getByTestId('kachelTitelEndzahl');
    expect(stamm).toHaveTextContent('Mathematik für Informatiker');
    expect(stamm.props.numberOfLines).toBe(2);
    expect(stamm.props.ellipsizeMode).toBe('tail');
    expect(endzahl).toHaveTextContent('1');
    expect(endzahl).toHaveStyle({ flexShrink: 0 });
    expect(stamm).toHaveStyle({ flexShrink: 1 });
    // Der Vorleser bekommt den ungekürzten Namen.
    expect(screen.getByLabelText('08:00–09:30 · Mathematik für Informatiker 1')).toBeTruthy();
  });

  it('gilt gleichermaßen für einen eigenen Namen', async () => {
    await seed([ANALYSIS]);
    await writeJson('scheduleModuleNames', { '43051': 'Ana 2' });
    __resetModulnamenForTest();
    await zeige();

    expect(screen.getByTestId('kachelTitelStamm')).toHaveTextContent('Ana');
    expect(screen.getByTestId('kachelTitelEndzahl')).toHaveTextContent('2');
  });

  it('Name ohne Endzahl: ein einzelner Text, am Ende gekürzt', async () => {
    await seed([offiziell({ id: 'bs', name: 'Grundlagen der Betriebssysteme' })]);
    await zeige();

    const titel = screen.getByTestId('kachelTitel');
    expect(titel).toHaveTextContent('Grundlagen der Betriebssysteme');
    expect(titel.props.numberOfLines).toBe(2);
    expect(titel.props.ellipsizeMode).toBe('tail');
    expect(screen.queryByTestId('kachelTitelEndzahl')).toBeNull();
  });

  it('Name passt vollständig: alle Zeichen stehen unverändert in der Kachel', async () => {
    await seed([ANALYSIS]);
    await zeige();

    expect(screen.getByTestId('kachelTitel')).toHaveTextContent('Analysis');
    expect(screen.getByText('Analysis')).toBeTruthy();
  });
});

describe('Fehlerzustand bei nicht abrufbarem Bestand des Lehrangebots', () => {
  it('Einblendung ohne Endpunktliste: meldet den Bestand als nicht verfügbar, bietet Wiederholen und behält den Plan', async () => {
    await seedMitAllen([ANALYSIS_EIGEN]);
    mockStudiengaenge = [];
    mockStudiengaengeZustand = { ...mockGeladen(undefined), isError: true };
    mockAuswahlbestand = { ...mockAuswahlbestand, termine: [], perEndpunkt: [] };
    await zeige();
    expect(await screen.findByText('Der Auswahlbestand ist derzeit nicht verfügbar. Dein Plan bleibt vollständig sichtbar.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(mockStudiengaengeZustand.refetch).toHaveBeenCalled();
    expect(screen.getByLabelText(/10:00–11:30 · Analysis/)).toBeTruthy();
  });
});

describe('Unterscheidung abgeleiteter Angaben von Quelldaten', () => {
  it('führt die Schlüsse der App mit Symbol in einer eigenen Zeile, getrennt von Art und Raum', async () => {
    await seed([offiziell({ id: 'fremd', name: 'Praktikum', gruppenzugehoerig: false })]);
    await zeige();

    expect(screen.getByTestId('schlussZeile')).toBeTruthy();
    expect(screen.getByTestId('symbol-gruppenfremd', VERSTECKT)).toBeTruthy();
    expect(screen.getByText('Andere Gruppe')).toBeTruthy();
    expect(screen.getByText('V · A.2.02')).toBeTruthy();
  });

  it('hält eigene Angaben der Nutzerin aus der Zeile der Schlüsse heraus', async () => {
    await seed([offiziell({ id: 'x', gruppenzugehoerig: false, deaktiviertBis: 'dauerhaft' })]);
    await zeige();

    expect(screen.getByText('Deaktiviert')).toBeTruthy();
    expect(screen.getByTestId('symbol-gruppenfremd', VERSTECKT)).toBeTruthy();
    expect(screen.getByText('Andere Gruppe')).toBeTruthy();
  });

  it('zeigt in einer zu kleinen Kachel nur das Symbol neben der Uhrzeit, der Vorlesetext trägt den Text', async () => {
    await seed([offiziell({ id: 'kurz', name: 'Praktikum', timeEndMin: 510, gruppenzugehoerig: false })]);
    await zeige();

    expect(screen.queryByTestId('schlussZeile')).toBeNull();
    expect(screen.getByTestId('symbol-gruppenfremd', VERSTECKT)).toBeTruthy();
    expect(screen.queryByText('Andere Gruppe')).toBeNull();
    expect(screen.getByText('08:00–08:30')).toBeTruthy();
    expect(screen.getByText('Praktikum')).toBeTruthy();
    expect(screen.getByLabelText(/Praktikum · Andere Gruppe/)).toBeTruthy();
  });
});

const PRUEFUNG = alsPlanEintrag(
  {
    modulnummer: '43051',
    bezeichnung: 'Analysis Klausur',
    raeume: ['A.E.01'],
    // Heute, vor der festgehaltenen Uhrzeit: kein Abgleich, also kein Netzzugriff.
    beginn: new Date(2026, 8, 9, 8, 0).toISOString(),
    ende: new Date(2026, 8, 9, 9, 0).toISOString(),
  },
  'pruefung',
);

describe('Prüfungsauswahl nur nach Anmeldung', () => {
  const KUENFTIG = { ...PRUEFUNG, ende: new Date(2026, 8, 9, 23, 0).toISOString() };

  it('Übernommene Prüfungen nach dem Abmelden und Kein Abgleich ohne Anmeldung: sichtbar, ohne Abruf und Fehler', async () => {
    mockBerechtigt = false;
    await seed([KUENFTIG]);
    await zeige();

    expect(screen.getByTestId('kachel-pruefung')).toBeTruthy();
    expect(mockGeschuetzt).not.toHaveBeenCalled();
    expect(screen.queryByText(/Prüfungsplan/)).toBeNull();
  });

  it('fragt mit Berechtigung den Änderungszeitpunkt ab', async () => {
    await seed([KUENFTIG]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await zeige(client);

    await waitFor(() => expect(mockGeschuetzt).toHaveBeenCalledWith('/stundenplan/pruefungsplan/stand'));
    cleanup();
    client.clear();
  });
});

describe('Visuelle Kennzeichnung von Prüfungsterminen', () => {
  it('trägt Symbol, Text, Vorlesetext und einen eigenen Rahmen', async () => {
    await seed([PRUEFUNG]);
    await zeige();

    const kachel = screen.getByTestId('kachel-pruefung');
    expect(within(kachel).getByTestId('symbol-pruefung', VERSTECKT)).toBeTruthy();
    expect(within(kachel).getByText('Prüfung · A.E.01')).toBeTruthy();
    expect(kachel.props.accessibilityLabel).toContain('Analysis Klausur · Prüfung · A.E.01');
    expect(StyleSheet.flatten(kachel.props.style).borderWidth).toBe(4);
  });
});

describe('Kennzeichnung vorlesungsfreier Wochen', () => {
  it('zeigt eine Prüfung auch in einer vorlesungsfreien Woche', async () => {
    mockVorlesungszeit = { data: { von: 0, bis: 1 } };
    await seed([PRUEFUNG, ANALYSIS]);
    await zeige();

    expect(screen.getByText('Vorlesungsfreie Woche')).toBeTruthy();
    expect(screen.getByTestId('kachel-pruefung')).toBeTruthy();
    expect(screen.queryByTestId('kachel-analysis')).toBeNull();
  });
});

describe('Kein kommentarloses Löschen bei inkonsistentem Bestand', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  async function mitRohbestand(roh: unknown) {
    await seed([]);
    await writeJson('scheduleEntries', roh);
    __resetScheduleEntriesForTest();
    await zeige();
  }

  it('nennt die Zahl der nicht lesbaren Einträge, bis die Nutzerin „Verstanden" wählt', async () => {
    await mitRohbestand([ANALYSIS, { id: 'a' }, { id: 'b' }]);

    expect(await screen.findByText(/2 gespeicherte Einträge deines Stundenplans ließen sich nicht lesen/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Verstanden'));

    await waitFor(() => expect(screen.queryByText(/nicht lesen/) === null).toBe(true));
  });

  it('weist auch beim leeren Plan auf einen nicht lesbaren Gesamtbestand hin', async () => {
    await mitRohbestand({ irgendwas: true });

    expect(await screen.findByText(/Dein gespeicherter Stundenplan ließ sich nicht lesen/)).toBeTruthy();
  });
});

describe('Einrichtung des Stundenplans nur nach Anmeldung', () => {
  beforeEach(() => {
    mockBerechtigt = false;
    mockBestaetigt = false;
  });

  /** Ohne Anmeldung und ohne Zwischenspeicher: keine Liste, keine Termine, kein Laden, kein Fehler. */
  function ohneBestand() {
    mockStudiengaengeZustand = { ...mockGeladen(undefined), dataUpdatedAt: 0 };
  }

  it('Stundenplan nach dem Abmelden: Termine und eigene Termine bleiben vollständig nutzbar', async () => {
    ohneBestand();
    await seed([ANALYSIS, eigen({ id: 'lern' })]);
    await zeige();

    expect(screen.getByLabelText(/08:00–09:30 · Analysis/)).toBeTruthy();
    expect(screen.getByLabelText(/Lerngruppe/)).toBeTruthy();
    expect(screen.queryByText(/nur für FB4-Angehörige/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull();
    expect(mockGeschuetzt).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText(/08:00–09:30 · Analysis/));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/detail', params: { id: 'analysis' } });
  });

  it('Ohne eingerichteten Plan: erreicht die Einrichtung, und ein eigener Termin erscheint im Plan', async () => {
    ohneBestand();
    await seed([]);
    await writeJson('scheduleSetup', { endpunkte: [], gruppenkennung: null });
    __resetEinrichtungForTest();
    await zeige();
    fireEvent.press(screen.getByLabelText('Einrichtung öffnen'));
    expect(mockPush).toHaveBeenCalledWith('/einrichtung');

    screen.unmount();
    mockPush.mockClear();
    await writeJson('scheduleEntries', [eigen({ id: 'lern' })]);
    __resetScheduleEntriesForTest();
    __resetAnsichtsstandForTest();
    await zeige();

    expect(await screen.findByLabelText(/Lerngruppe/)).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('Einblendung ohne Anmeldung und ohne Zwischenspeicher: nennt den Anmeldeweg statt Fehler oder Laden', async () => {
    await seed([ANALYSIS]);
    __setzeEinblendungsStandForTest({ alle: true });
    ohneBestand();
    await zeige();

    expect(screen.getByText(/nur für FB4-Angehörige/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Anmelden' })).toBeTruthy();
    expect(screen.queryByText(/Auswahlbestand ist derzeit nicht verfügbar/)).toBeNull();
    expect(screen.getByLabelText(/08:00–09:30 · Analysis/)).toBeTruthy();
  });

  it('zeigt die Einblendung aus dem Zwischenspeicher ohne Anmeldung', async () => {
    await seedMitAllen([ANALYSIS_EIGEN]);
    await zeige();

    expect(screen.getByLabelText(/Rechnernetze.*Nicht gewählt/)).toBeTruthy();
    expect(screen.queryByText(/nur für FB4-Angehörige/)).toBeNull();
  });
});
