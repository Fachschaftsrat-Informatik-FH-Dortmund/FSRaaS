import AsyncStorage from '@react-native-async-storage/async-storage';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { writeJson } from '@/storage/kv';
import { ThemeProvider } from '@/theme';
import { SCHEDULE_NEUTRAL } from '@/theme/tokens';
import { anzeigeFarbe, farbeFuerVeranstaltung } from '../farbe';
import { __resetAnsichtEinstellungenForTest } from '../ansichtEinstellungen';
import { __resetScheduleEntriesForTest, readScheduleEntries } from '../planStore';
import type { CustomPlanEntry, PlanEntry } from '../typen';
import { termineDesTages } from '../wochenansicht';
import { TerminEditorScreen } from './TerminEditorScreen';
import RouteTermin from '../../../../app/(tabs)/(schedule)/termin';

const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: mockBack }),
  useLocalSearchParams: () => mockParams,
}));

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

async function seed(entries: PlanEntry[], params: Record<string, string> = {}) {
  await AsyncStorage.clear();
  await writeJson('scheduleEntries', entries);
  __resetScheduleEntriesForTest();
  __resetAnsichtEinstellungenForTest();
  mockParams = params;
}

async function zeige() {
  render(
    <ThemeProvider>
      <TerminEditorScreen />
    </ThemeProvider>,
  );
  await waitFor(() => expect(screen.queryByText('Wird geladen …') === null).toBe(true));
}

function fuelle(felder: Record<string, string>) {
  for (const [label, wert] of Object.entries(felder)) {
    fireEvent.changeText(screen.getByLabelText(label), wert);
  }
}

/** Öffnet die Zeit-/Datumsauswahl über das zugehörige Anzeigefeld und löst die Wahl über den nativen Picker-Ersatz aus (`jest.setup.js`). */
function waehleZeit(label: string, testId: string, stunden: number, minuten: number) {
  fireEvent.press(screen.getByLabelText(label));
  const datum = new Date(2000, 0, 1, stunden, minuten);
  fireEvent(screen.getByTestId(testId), 'change', { type: 'set' }, datum);
}

function waehleDatum(jahr: number, monat: number, tag: number) {
  fireEvent.press(screen.getByLabelText('Datum'));
  fireEvent(screen.getByTestId('datum-picker'), 'change', { type: 'set' }, new Date(jahr, monat - 1, tag));
}

beforeEach(() => jest.clearAllMocks());
afterEach(cleanup);

describe('Anlegen eigener Termine', () => {
  it('legt einen Termin mit Titel, Wochentag, Beginn- und Endzeit im Plan an', async () => {
    await seed([]);
    await zeige();

    fuelle({ Titel: 'Lerngruppe' });
    fireEvent(screen.getByTestId('wochentag-picker'), 'valueChange', 'Thu');
    waehleZeit('Beginn', 'beginn-picker', 14, 0);
    waehleZeit('Ende', 'ende-picker', 15, 30);
    fireEvent.press(screen.getByLabelText('Termin anlegen'));

    await waitFor(async () => expect(await readScheduleEntries()).toHaveLength(1));
    const [eintrag] = (await readScheduleEntries()) as CustomPlanEntry[];
    expect(eintrag).toMatchObject({
      kind: 'eigen',
      title: 'Lerngruppe',
      weekday: 'Thu',
      timeBeginMin: 840,
      timeEndMin: 930,
    });
    expect(mockBack).toHaveBeenCalled();
  });

  // Requirement „Farbwahl je Termin": Farbautomatik abschaltbar. Seit dem
  // Prüfprotokoll vom 2026-09-09 (Abschnitt 3) wird die automatisch vergebene
  // Farbe auch bei abgeschalteter Automatik gespeichert — sonst wirkte das
  // Wiedereinschalten nicht. Die neutrale Fläche entsteht erst in der
  // Darstellung (`anzeigeFarbe`, `farbe.ts`).
  it('speichert auch bei abgeschalteter Farbautomatik die automatische Farbe, damit das Wiedereinschalten wirkt', async () => {
    await AsyncStorage.clear();
    await writeJson('scheduleEntries', []);
    await writeJson('scheduleViewSettings', { zeitachse: true, sprungZuHeute: true, farbautomatik: false });
    __resetScheduleEntriesForTest();
    __resetAnsichtEinstellungenForTest();
    mockParams = {};
    await zeige();

    fuelle({ Titel: 'Lerngruppe' });
    waehleZeit('Beginn', 'beginn-picker', 14, 0);
    waehleZeit('Ende', 'ende-picker', 15, 30);
    fireEvent.press(screen.getByLabelText('Termin anlegen'));

    await waitFor(async () => expect(await readScheduleEntries()).toHaveLength(1));
    const [eintrag] = (await readScheduleEntries()) as CustomPlanEntry[];
    expect(eintrag!.color).toBe(farbeFuerVeranstaltung('Lerngruppe'));
    expect(eintrag!.farbeVonNutzer).not.toBe(true);
    expect(anzeigeFarbe(eintrag!, false)).toBe(SCHEDULE_NEUTRAL);
  });

  it('schreibt nichts und benennt den Fehler, wenn Pflichtangaben fehlen', async () => {
    await seed([]);
    await zeige();

    fireEvent.press(screen.getByLabelText('Termin anlegen'));
    expect(screen.getByText('Bitte gib einen Titel an.')).toBeTruthy();

    fuelle({ Titel: 'Lerngruppe' });
    waehleZeit('Beginn', 'beginn-picker', 15, 0);
    waehleZeit('Ende', 'ende-picker', 14, 0);
    fireEvent.press(screen.getByLabelText('Termin anlegen'));
    expect(screen.getByText('Das Ende muss nach dem Beginn liegen.')).toBeTruthy();

    expect(await readScheduleEntries()).toHaveLength(0);
    expect(mockBack).not.toHaveBeenCalled();
  });
});

describe('Zusatzangaben beim Anlegen eigener Termine', () => {
  it('speichert Raum und lehrende Person am Termin', async () => {
    await seed([]);
    await zeige();

    fuelle({
      Titel: 'Lerngruppe',
      'Raum (optional)': 'B.114',
      'Lehrende Person (optional)': 'Tutorin',
    });
    fireEvent.press(screen.getByLabelText('Termin anlegen'));

    await waitFor(async () => expect(await readScheduleEntries()).toHaveLength(1));
    const [eintrag] = (await readScheduleEntries()) as CustomPlanEntry[];
    expect(eintrag).toMatchObject({ roomId: 'B.114', lecturerName: 'Tutorin' });
  });
});

describe('Wiederkehrend oder einmalig bei eigenen Terminen', () => {
  it('legt einen wöchentlich wiederkehrenden Eintrag ohne Gültigkeitsgrenzen an', async () => {
    await seed([]);
    await zeige();

    fuelle({ Titel: 'Lerngruppe' });
    fireEvent.press(screen.getByLabelText('Termin anlegen'));

    await waitFor(async () => expect(await readScheduleEntries()).toHaveLength(1));
    const [eintrag] = (await readScheduleEntries()) as CustomPlanEntry[];
    expect(eintrag).toMatchObject({ wiederkehrend: true, gueltigVon: null, gueltigBis: null });
  });

  it('legt einen einmaligen Eintrag mit Gültigkeitsgrenzen auf demselben Datum an', async () => {
    await seed([]);
    await zeige();

    fuelle({ Titel: 'Klausur' });
    fireEvent(screen.getByLabelText('Wöchentlich wiederkehrend'), 'valueChange', false);
    waehleDatum(2026, 11, 24);
    fireEvent.press(screen.getByLabelText('Termin anlegen'));

    await waitFor(async () => expect(await readScheduleEntries()).toHaveLength(1));
    const [eintrag] = (await readScheduleEntries()) as CustomPlanEntry[];
    const erwartet = Math.floor(new Date(2026, 10, 24, 12, 0, 0).getTime() / 1000);
    expect(eintrag).toMatchObject({ wiederkehrend: false, gueltigVon: erwartet, gueltigBis: erwartet });
  });

  it('bietet aus dem Planungsmodus weder Wochentag- noch Wiederholungswahl an und legt stets wöchentlich auf dem sichtbaren Tag an', async () => {
    await seed([], { wochentag: 'Thu', planung: '1' });
    await zeige();

    expect(screen.queryByTestId('wochentag-picker')).toBeNull();
    expect(screen.queryByLabelText('Wöchentlich wiederkehrend')).toBeNull();

    fuelle({ Titel: 'Eigener Termin' });
    fireEvent.press(screen.getByLabelText('Termin anlegen'));

    await waitFor(async () => expect(await readScheduleEntries()).toHaveLength(1));
    const [eintrag] = (await readScheduleEntries()) as CustomPlanEntry[];
    expect(eintrag).toMatchObject({ weekday: 'Thu', wiederkehrend: true });
  });
});

// Requirement REMOVED „Eigenen Termin als Prüfung kennzeichnen" (Change
// `planungsmodus-anzeige`): der Schalter entfällt ersatzlos.
describe('Eigenen Termin als Prüfung kennzeichnen (entfallen)', () => {
  it('bietet keinen Schalter mehr, einen eigenen Termin als Prüfung zu kennzeichnen', async () => {
    await seed([]);
    await zeige();

    expect(screen.queryByLabelText(/Prüfung/)).toBeNull();
  });
});

describe('Bearbeiten und Löschen eigener Termine über sichtbaren Weg', () => {
  it('bearbeitet einen bestehenden Termin im selben Bildschirm', async () => {
    await seed([eigen({ id: 'lern' })], { id: 'lern' });
    await zeige();

    expect(screen.getByLabelText('Titel').props.value).toBe('Lerngruppe');
    fuelle({ Titel: 'Lerngruppe neu' });
    waehleZeit('Ende', 'ende-picker', 15, 0);
    fireEvent.press(screen.getByLabelText('Änderungen speichern'));

    await waitFor(async () => {
      const gespeichert = (await readScheduleEntries()) as CustomPlanEntry[];
      expect(gespeichert).toHaveLength(1);
      expect(gespeichert[0]!.title).toBe('Lerngruppe neu');
      expect(gespeichert[0]!.timeEndMin).toBe(900);
    });
    expect(mockBack).toHaveBeenCalled();
  });
});

describe('Erfassung von Uhrzeit und Datum über systemeigene Auswahl', () => {
  it('erfasst die Beginnzeit über die systemeigene Zeitauswahl, sodass eine unzulässige Uhrzeit nicht entstehen kann', async () => {
    await seed([]);
    await zeige();

    // Vor dem Antippen ist die Auswahl geschlossen — kein Freitextfeld mehr.
    expect(screen.queryByTestId('beginn-picker')).toBeNull();

    fuelle({ Titel: 'Lerngruppe' });
    waehleZeit('Beginn', 'beginn-picker', 9, 15);
    fireEvent.press(screen.getByLabelText('Termin anlegen'));

    await waitFor(async () => expect(await readScheduleEntries()).toHaveLength(1));
    const [eintrag] = (await readScheduleEntries()) as CustomPlanEntry[];
    expect(eintrag!.timeBeginMin).toBe(9 * 60 + 15);
  });

  it('erfasst das Datum eines einmaligen Termins über die systemeigene Datumsauswahl', async () => {
    await seed([]);
    await zeige();

    fuelle({ Titel: 'Klausur' });
    fireEvent(screen.getByLabelText('Wöchentlich wiederkehrend'), 'valueChange', false);
    expect(screen.queryByTestId('datum-picker')).toBeNull();

    waehleDatum(2027, 2, 3);
    fireEvent.press(screen.getByLabelText('Termin anlegen'));

    await waitFor(async () => expect(await readScheduleEntries()).toHaveLength(1));
    const [eintrag] = (await readScheduleEntries()) as CustomPlanEntry[];
    const erwartet = Math.floor(new Date(2027, 1, 3, 12, 0, 0).getTime() / 1000);
    expect(eintrag!.gueltigVon).toBe(erwartet);
  });
});

describe('Routendatei des Termin-Editors', () => {
  it('ist ein reines Re-Export des Bildschirms (SHELL-F-050)', () => {
    expect(RouteTermin).toBe(TerminEditorScreen);
  });
});

describe('Wiederkehrend oder einmalig bei eigenen Terminen: Wochentag eines einmaligen Eintrags', () => {
  // 2026-09-09 ist ein Mittwoch, die Woche beginnt am Montag, dem 2026-09-07.
  async function legeEinmaligAn() {
    fuelle({ Titel: 'Klausureinsicht' });
    fireEvent(screen.getByTestId('wochentag-picker'), 'valueChange', 'Mon');
    fireEvent(screen.getByLabelText('Wöchentlich wiederkehrend'), 'valueChange', false);
    waehleDatum(2026, 9, 9);
  }

  it('zeigt den Termin in der Wochenansicht am Tag seines Datums, auch wenn zuvor Montag gewählt war', async () => {
    await seed([]);
    await zeige();
    await legeEinmaligAn();
    fireEvent.press(screen.getByLabelText('Termin anlegen'));

    await waitFor(async () => expect(await readScheduleEntries()).toHaveLength(1));
    const eintraege = await readScheduleEntries();
    expect(termineDesTages(eintraege, '2026-09-07', 'Wed')).toHaveLength(1);
    expect(termineDesTages(eintraege, '2026-09-07', 'Mon')).toHaveLength(0);
    expect(eintraege[0]!.weekday).toBe('Wed');
  });

  it('blendet das Wochentagsfeld bei einmalig aus und bei wöchentlich wieder ein', async () => {
    await seed([]);
    await zeige();
    expect(screen.getByTestId('wochentag-picker')).toBeTruthy();

    fireEvent(screen.getByLabelText('Wöchentlich wiederkehrend'), 'valueChange', false);
    expect(screen.queryByTestId('wochentag-picker')).toBeNull();

    fireEvent(screen.getByLabelText('Wöchentlich wiederkehrend'), 'valueChange', true);
    expect(screen.getByTestId('wochentag-picker')).toBeTruthy();
  });
});

describe('Gültigkeitszeitraum je Eintrag änderbar: Bearbeiten eines wöchentlichen Termins', () => {
  it('behält den im Termindetail gesetzten Zeitraum, wenn nur der Titel geändert wird', async () => {
    await seed([eigen({ id: 'w1', gueltigVon: 1788000000, gueltigBis: 1790000000 })], { id: 'w1' });
    await zeige();
    fuelle({ Titel: 'Lerngruppe neu' });
    fireEvent.press(screen.getByLabelText('Änderungen speichern'));

    await waitFor(async () => expect((await readScheduleEntries())[0]).toMatchObject({ title: 'Lerngruppe neu' }));
    expect((await readScheduleEntries())[0]).toMatchObject({
      wiederkehrend: true,
      gueltigVon: 1788000000,
      gueltigBis: 1790000000,
    });
  });
});
