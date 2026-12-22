import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import { Linking } from 'react-native';

import { api } from '@/net/client';
import { writeJson } from '@/storage/kv';
import { ThemeProvider } from '@/theme';
import { __resetModulnamenForTest } from '../modulnamen';
import { __resetScheduleEntriesForTest } from '../planStore';
import type { CustomPlanEntry } from '../typen';
import { ExportScreen } from './ExportScreen';

jest.mock('expo-file-system', () => require('../../semester-ticket/testing/fakeFileSystem'));
jest.mock('expo-calendar', () => require('../testing/fakeKalender'));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(() => Promise.resolve(true)),
  shareAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/net/client', () => ({ api: { GET: jest.fn() }, unwrap: (r: { data: unknown }) => r.data }));
jest.mock('@/net/geschuetzt', () => ({ geschuetzteApi: {} }));

const { __dateien } = jest.requireMock<typeof import('../../semester-ticket/testing/fakeFileSystem')>(
  'expo-file-system',
);

const { __eintraege, __stand, __zuruecksetzen, requestCalendarPermissions } =
  jest.requireMock<typeof import('../testing/fakeKalender')>('expo-calendar');

const lerngruppe: CustomPlanEntry = {
  kind: 'eigen',
  id: 'e',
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
};

const SEMESTER = { semesterBeginn: '2027-03-01', semesterEnde: '2027-07-31' };

function liefere(semestertermine: object) {
  jest.mocked(api.GET).mockResolvedValue({ data: { semestertermine } } as never);
}

let client: QueryClient;

async function oeffnen() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ExportScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByText('Als Kalenderdatei exportieren')).toBeTruthy());
}

function waehle(feld: 'Von' | 'Bis', datum: Date) {
  fireEvent.press(screen.getByLabelText(feld));
  fireEvent(screen.getByTestId(`${feld.toLowerCase()}-picker`), 'onChange', {}, datum);
}

const knopf = () => screen.getByRole('button', { name: 'Als Kalenderdatei exportieren' });
const gesperrt = () => knopf().props.accessibilityState?.disabled === true;

beforeEach(async () => {
  jest.clearAllMocks();
  __dateien.clear();
  __zuruecksetzen();
  await AsyncStorage.clear();
  await writeJson('scheduleEntries', [lerngruppe]);
  __resetScheduleEntriesForTest();
  __resetModulnamenForTest();
  liefere(SEMESTER);
});

afterEach(() => {
  cleanup();
  client.clear();
});

describe('Vorbelegter Exportzeitraum', () => {
  it('belegt Von und Bis mit dem aktuellen Semester vor', async () => {
    await oeffnen();
    await waitFor(() => expect(screen.getByText('01.03.2027')).toBeTruthy());
    expect(screen.getByText('31.07.2027')).toBeTruthy();
    expect(screen.getByText('1 Termin ausgewählt.')).toBeTruthy();
  });

  it('lässt die Felder ohne Semesterdaten leer und erklärt das', async () => {
    liefere({});
    await oeffnen();
    await waitFor(() => expect(screen.getByText(/Semesterdaten sind nicht verfügbar/)).toBeTruthy());
    expect(screen.getAllByText('Datum wählen')).toHaveLength(2);
    expect(screen.getByText('Wähle Von und Bis.')).toBeTruthy();
    expect(gesperrt()).toBe(true);

    waehle('Von', new Date(2027, 2, 1));
    waehle('Bis', new Date(2027, 2, 31));
    expect(gesperrt()).toBe(false);
  });

  it('überschreibt eine Eingabe nicht mit spät eintreffenden Semesterdaten', async () => {
    let antworte!: (r: unknown) => void;
    jest.mocked(api.GET).mockReturnValue(new Promise((r) => (antworte = r)) as never);
    await oeffnen();
    waehle('Von', new Date(2027, 3, 5));
    antworte({ data: { semestertermine: SEMESTER } });
    await waitFor(() => expect(screen.getByText('31.07.2027')).toBeTruthy());
    expect(screen.getByText('05.04.2027')).toBeTruthy();
  });

  it('sperrt den Export, wenn Bis vor Von liegt', async () => {
    await oeffnen();
    await waitFor(() => expect(screen.getByText('01.03.2027')).toBeTruthy());
    waehle('Bis', new Date(2027, 1, 1));
    expect(screen.getByText('„Bis“ liegt vor „Von“.')).toBeTruthy();
    expect(gesperrt()).toBe(true);
  });
});

describe('Auswahl der Terminarten beim Export', () => {
  it('hat alle drei Arten vorausgewählt und sperrt ohne Auswahl', async () => {
    await oeffnen();
    const schalter = ['Offizielle Termine', 'Eigene Termine', 'Prüfungen'].map((l) => screen.getByLabelText(l));
    expect(schalter.map((s) => s.props.value)).toEqual([true, true, true]);
    for (const s of schalter) fireEvent(s, 'valueChange', false);
    expect(screen.getByText('Wähle mindestens eine Terminart.')).toBeTruthy();
    expect(gesperrt()).toBe(true);
  });

  it('sperrt, wenn im Zeitraum kein Termin der gewählten Arten liegt', async () => {
    await oeffnen();
    await waitFor(() => expect(screen.getByText('01.03.2027')).toBeTruthy());
    fireEvent(screen.getByLabelText('Eigene Termine'), 'valueChange', false);
    expect(screen.getByText('Im Zeitraum liegt kein Termin der gewählten Arten.')).toBeTruthy();
    expect(gesperrt()).toBe(true);
  });
});

describe('iCal-Export', () => {
  it('nennt die fehlende Aktualisierung und teilt die erzeugte Datei', async () => {
    await oeffnen();
    await waitFor(() => expect(gesperrt()).toBe(false));
    expect(screen.getByText(/aktualisiert sich nicht selbst/)).toBeTruthy();
    fireEvent.press(knopf());
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalled());
    expect(__dateien.get('file:///cache/stundenplan.ics')).toContain('SUMMARY:Lerngruppe');
    expect(screen.queryByText(/Export ist fehlgeschlagen/)).toBeNull();
  });

  it('meldet einen Fehler sichtbar', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(Sharing.shareAsync).mockRejectedValueOnce(new Error('x'));
    await oeffnen();
    await waitFor(() => expect(gesperrt()).toBe(false));
    fireEvent.press(knopf());
    await waitFor(() => expect(screen.getByText(/Export ist fehlgeschlagen/)).toBeTruthy());
  });
});

const drueckeKalenderAuswahl = async () => {
  await oeffnen();
  await waitFor(() => expect(gesperrt()).toBe(false));
  fireEvent.press(screen.getByRole('button', { name: 'Kalender auswählen' }));
};

describe('Gleichrangiger Datei-Export und Verhalten bei verweigerter Berechtigung', () => {
  it('bietet beide Wege an und fragt die Berechtigung nicht beim Öffnen an', async () => {
    await oeffnen();
    expect(screen.getByText('In einen Kalender auf diesem Gerät')).toBeTruthy();
    expect(screen.getByText('Als Datei für ein anderes Programm')).toBeTruthy();
    expect(screen.getByText(/braucht die App Zugriff auf deinen Kalender/)).toBeTruthy();
    expect(requestCalendarPermissions).not.toHaveBeenCalled();
  });

  it('bietet nach einer Ablehnung Systemeinstellungen und Datei-Export an', async () => {
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    __stand.erlaubt = false;
    await drueckeKalenderAuswahl();
    fireEvent.press(await screen.findByRole('button', { name: 'Systemeinstellungen öffnen' }));
    expect(openSettings).toHaveBeenCalled();
    expect(gesperrt()).toBe(false);

    // Nach dem Erteilen führt derselbe Knopf weiter.
    __stand.erlaubt = true;
    fireEvent.press(screen.getByRole('button', { name: 'Kalender auswählen' }));
    expect(await screen.findByRole('radio', { name: 'Uni' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Systemeinstellungen öffnen' })).toBeNull();
  });
});

describe('Kalenderexport in Gerätekalender', () => {
  it('überträgt erst nach der Wahl des Kalenders und meldet das Ergebnis', async () => {
    await drueckeKalenderAuswahl();
    fireEvent.press(await screen.findByRole('radio', { name: 'Uni' }));
    expect(screen.queryByRole('radio', { name: 'Feiertage' })).toBeNull();
    expect(__eintraege.size).toBe(0);
    fireEvent.press(screen.getByRole('button', { name: 'In „Uni“ übertragen' }));
    expect(await screen.findByText('1 Termin in „Uni“ übertragen.')).toBeTruthy();
    expect([...__eintraege.values()]).toMatchObject([{ kalenderId: 'k2', daten: { title: 'Lerngruppe' } }]);

    // Danach steht die vorherige Übertragung samt Schalter da.
    expect(await screen.findByText(/Zuletzt übertragen am .* in „Uni“/)).toBeTruthy();
    expect(screen.getByLabelText('Vorherige Übertragung ersetzen').props.value).toBe(true);
  });

  it('sperrt die Übertragung ohne gewählte Terminart', async () => {
    await drueckeKalenderAuswahl();
    fireEvent.press(await screen.findByRole('radio', { name: 'Uni' }));
    fireEvent(screen.getByLabelText('Eigene Termine'), 'valueChange', false);
    const knopfUni = screen.getByRole('button', { name: 'In „Uni“ übertragen' });
    expect(knopfUni.props.accessibilityState?.disabled).toBe(true);
  });

  it('meldet einen Fehler sichtbar und lässt den Kalender unverändert', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    __stand.anlegenScheitertBei = 1;
    await drueckeKalenderAuswahl();
    fireEvent.press(await screen.findByRole('radio', { name: 'Uni' }));
    fireEvent.press(screen.getByRole('button', { name: 'In „Uni“ übertragen' }));
    expect(await screen.findByText(/Übertragung ist fehlgeschlagen/)).toBeTruthy();
    expect(__eintraege.size).toBe(0);
  });

  it('erklärt, wenn es keinen beschreibbaren Kalender gibt', async () => {
    __stand.kalender = [];
    await drueckeKalenderAuswahl();
    expect(await screen.findByText(/keinen Kalender, in den die App schreiben darf/)).toBeTruthy();
  });
});
