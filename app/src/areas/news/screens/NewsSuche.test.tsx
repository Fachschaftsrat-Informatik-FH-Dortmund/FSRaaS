import AsyncStorage from '@react-native-async-storage/async-storage';
import { configure, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';
import { _zuruecksetzenFuerTests } from '../angepinnt';
import type { Meldung } from '../api';
import { NewsScreen } from './NewsScreen';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));
jest.mock('@/state/useOnlineStatus', () => ({ useOnlineStatus: () => true }));

let mockQuery: Record<string, unknown>;
jest.mock('../api', () => ({ useMeldungen: () => mockQuery }));

const meldung = (id: string, extra: Partial<Meldung> = {}): Meldung => ({
  id,
  titel: `Titel ${id}`,
  text: `Text ${id}`,
  veroeffentlichtAm: new Date(Date.now() - 86_400_000).toISOString(),
  klassifizierung: 'fsr-news',
  quelle: 'FSR FB4',
  ...extra,
});

function mockQ(meldungen: Meldung[], over: Record<string, unknown> = {}) {
  return {
    data: { meldungen, zurueckgezogen: [] },
    isPending: false,
    isError: false,
    isFetching: false,
    isStale: false,
    isRefetching: false,
    isRefetchError: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    hasNextPage: false,
    fetchNextPage: jest.fn(),
    error: null,
    dataUpdatedAt: Date.now(),
    refetch: jest.fn(),
    ...over,
  };
}

const BESTAND = [
  meldung('fest', { titel: 'Sommerfest' }),
  meldung('klausur', { titel: 'Klausur', klassifizierung: 'fb-aktuelles', quelle: 'Dekanat' }),
];

beforeEach(async () => {
  _zuruecksetzenFuerTests();
  await AsyncStorage.clear();
  mockQuery = mockQ(BESTAND);
});
afterEach(() => {
  cleanup();
  jest.spyOn(Date, 'now').mockRestore();
});

const zeigen = () =>
  render(
    <ThemeProvider>
      <NewsScreen />
    </ThemeProvider>,
  );

// Nur die Überschriften der Liste: die Filterabschnitte darüber sind ebenfalls Überschriften.
const titel = () =>
  within(screen.getByTestId('meldungsliste')).queryAllByRole('header').map((h) => h.props.children);
const suchen = (text: string) => fireEvent.changeText(screen.getByLabelText('Meldungen durchsuchen'), text);
const erweitern = () =>
  fireEvent(screen.getByLabelText('Erweiterte Suche (reguläre Ausdrücke)'), 'valueChange', true);
const ausdruck = (text: string) => fireEvent.changeText(screen.getByLabelText('Regulärer Ausdruck'), text);
// Verglichen wird ein Wahrheitswert, kein Element: Schlägt `toBeNull()` fehl,
// formatiert Jest den ganzen Komponentenbaum. Das dauert je Versuch über eine
// Sekunde und verbraucht die Wartezeit.
const fertig = () => waitFor(() => expect(screen.queryByText('Suche läuft …') === null).toBe(true));

// Der erste Durchlauf im Testprozess kann unter Last länger als die Vorgabe
// von 1 s dauern — das gilt für jede Wartestelle dieser Datei.
jest.setTimeout(30_000);
beforeAll(() => configure({ asyncUtilTimeout: 10_000 }));

describe('Kombinierbare Filterung der Meldungsliste', () => {
  it('filtert nach Klassifizierung und Verteiler, auch angepinnte Meldungen', async () => {
    zeigen();
    fireEvent.press(screen.getByLabelText('Meldung „Sommerfest“ anpinnen'));
    await waitFor(() => expect(screen.getByText('Angepinnt')).toBeTruthy());

    fireEvent.press(screen.getByText('Filter'));
    fireEvent.press(screen.getByRole('checkbox', { name: 'FB-Aktuelles' }));
    fireEvent.press(screen.getByRole('checkbox', { name: 'Dekanat' }));
    fireEvent.press(screen.getByRole('radio', { name: '7 Tage' }));

    expect(titel()).toEqual(['Klausur']);
    expect(screen.getByText('Filter (3 aktiv)')).toBeTruthy();
  });
});

describe('Kombination aus Filter und Suche', () => {
  it('zeigt nur, was Filter und Suchbegriff erfüllt', () => {
    zeigen();
    suchen('text');
    expect(titel()).toHaveLength(2);
    fireEvent.press(screen.getByText('Filter'));
    fireEvent.press(screen.getByRole('checkbox', { name: 'FSR-News' }));
    expect(titel()).toEqual(['Sommerfest']);
    suchen('Klausur');
    expect(screen.getByText('Keine Treffer')).toBeTruthy();
  });
});

describe('Kennzeichnung aktiver Einschränkung mit Rücksetzweg', () => {
  it('hebt alle Einschränkungen auf einmal auf, auch den erweiterten Modus', () => {
    zeigen();
    expect(screen.queryByText(/Suche oder Filter aktiv/)).toBeNull();
    erweitern();
    ausdruck('gibtsnicht');
    fireEvent.press(screen.getByText('Filter'));
    fireEvent.press(screen.getByRole('checkbox', { name: 'FSR-News' }));
    expect(screen.getByText(/Suche oder Filter aktiv/)).toBeTruthy();

    fireEvent.press(screen.getByText('Alle aufheben'));
    expect(screen.queryByText(/Suche oder Filter aktiv/)).toBeNull();
    expect(screen.getByLabelText('Meldungen durchsuchen').props.value).toBe('');
    expect(titel()).toHaveLength(2);
  });

  it('„Keine Treffer" ist vom leeren Bestand verschieden und bietet Rücksetzen', () => {
    zeigen();
    suchen('gibtsnicht');
    expect(screen.getByText('Keine Treffer')).toBeTruthy();
    expect(screen.queryByText('Keine aktuellen Meldungen')).toBeNull();
    fireEvent.press(screen.getByText('Einschränkungen aufheben'));
    expect(titel()).toHaveLength(2);
  });
});

describe('Hinweis auf unvollständigen Bestand bei aktiver Suche oder Filter', () => {
  it('weist darauf hin und lädt nur über den Knopf nach', () => {
    mockQuery = mockQ(BESTAND, { hasNextPage: true });
    zeigen();
    expect(screen.queryByText(/bereits geladenen/)).toBeNull();
    suchen('gibtsnicht');
    expect(screen.getByText('Berücksichtigt nur die bereits geladenen Meldungen.')).toBeTruthy();
    fireEvent(screen.getByTestId('meldungsliste'), 'onEndReached');
    expect(mockQuery.fetchNextPage).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Ältere Meldungen laden'));
    expect(mockQuery.fetchNextPage).toHaveBeenCalledTimes(1);
  });
});

describe('Erweiterter Suchmodus mit regulärem Ausdruck', () => {
  it('wertet die Eingabe als Ausdruck aus', async () => {
    zeigen();
    erweitern();
    ausdruck('^Sommer|Dekan.t');
    await fertig();
    expect(titel()).toHaveLength(2);
    ausdruck('^Sommer');
    await waitFor(() => expect(titel()).toEqual(['Sommerfest']));
  });
});

describe('Kennzeichnung eines ungültigen regulären Ausdrucks', () => {
  it('kennzeichnet den Fehler und behält die letzte gültige Trefferliste', async () => {
    zeigen();
    erweitern();
    ausdruck('Sommer');
    await waitFor(() => expect(titel()).toEqual(['Sommerfest']));
    ausdruck('Sommer(');
    expect(screen.getByText(/Ungültiger Ausdruck/)).toBeTruthy();
    await fertig();
    expect(titel()).toEqual(['Sommerfest']);
    expect(screen.queryByText('Keine Treffer')).toBeNull();
  });
});

describe('Hinweis auf nicht unterstützte Ausdrucksbestandteile', () => {
  it('nennt den Grund und behält die letzte gültige Trefferliste', async () => {
    zeigen();
    erweitern();
    ausdruck('Sommer');
    await waitFor(() => expect(titel()).toEqual(['Sommerfest']));
    ausdruck('Sommer(?=fest)');
    expect(screen.getByText(/Vor-\/Rückschau werden nicht unterstützt/)).toBeTruthy();
    expect(titel()).toEqual(['Sommerfest']);
  });
});

describe('Wahl der Groß-/Kleinschreibung im erweiterten Suchmodus', () => {
  it('bietet den Schalter nur dort an und wertet danach genau aus', async () => {
    zeigen();
    expect(screen.queryByLabelText('Groß-/Kleinschreibung beachten')).toBeNull();
    erweitern();
    ausdruck('sommer');
    await waitFor(() => expect(titel()).toEqual(['Sommerfest']));
    fireEvent(screen.getByLabelText('Groß-/Kleinschreibung beachten'), 'valueChange', true);
    await waitFor(() => expect(screen.getByText('Keine Treffer')).toBeTruthy());
  });
});

describe('Kennzeichnung eines Abbruchs der Ausdrucksauswertung', () => {
  it('stellt ein unvollständiges Ergebnis nicht als reguläres dar', async () => {
    let zeit = Date.now();
    jest.spyOn(Date, 'now').mockImplementation(() => (zeit += 600));
    zeigen();
    erweitern();
    ausdruck('Titel|Sommer|Klausur');
    await waitFor(() => expect(screen.getByText(/Das Ergebnis ist unvollständig/)).toBeTruthy());
  });
});
