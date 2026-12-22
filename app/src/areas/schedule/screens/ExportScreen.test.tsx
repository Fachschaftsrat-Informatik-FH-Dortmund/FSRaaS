import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';

import { api } from '@/net/client';
import { writeJson } from '@/storage/kv';
import { ThemeProvider } from '@/theme';
import { __resetModulnamenForTest } from '../modulnamen';
import { __resetScheduleEntriesForTest } from '../planStore';
import type { CustomPlanEntry } from '../typen';
import { ExportScreen } from './ExportScreen';

jest.mock('expo-file-system', () => require('../../semester-ticket/testing/fakeFileSystem'));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(() => Promise.resolve(true)),
  shareAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/net/client', () => ({ api: { GET: jest.fn() }, unwrap: (r: { data: unknown }) => r.data }));

const { __dateien } = jest.requireMock<typeof import('../../semester-ticket/testing/fakeFileSystem')>(
  'expo-file-system',
);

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
    expect(screen.getByText('1 Termin in der Datei.')).toBeTruthy();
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
